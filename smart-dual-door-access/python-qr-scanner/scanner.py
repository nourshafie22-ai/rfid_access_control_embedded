"""
Smart Dual Door – Python QR Scanner
====================================
Continuously fetches JPEG snapshots from the ESP32-CAM, detects QR codes
using OpenCV, validates them against the FastAPI backend, and commands the
ESP32-CAM to open or signal invalid.

Setup:
    1. Copy config.example.json to config.json
    2. Edit config.json with your ESP32-CAM IP and backend URL
    3. python scanner.py

Dependencies: opencv-python, numpy, requests
"""

import json
import time
import logging
import sys

import cv2
import numpy as np
import requests

# ── Load config.json ──────────────────────────────────────────────────────
try:
    with open("config.json", encoding="utf-8") as _f:
        _cfg = json.load(_f)
except FileNotFoundError:
    print("ERROR: config.json not found. Copy config.example.json to config.json and edit it.")
    sys.exit(1)

# Normalise ESP32 base: strip trailing /cam-lo.jpg if someone pasted the full image URL
_esp32_raw = _cfg["esp32_base_url"].rstrip("/")
ESP32_BASE = _esp32_raw[: -len("/cam-lo.jpg")] if _esp32_raw.endswith("/cam-lo.jpg") else _esp32_raw

BACKEND_BASE = _cfg["backend_base_url"].rstrip("/")
if not BACKEND_BASE.startswith(("http://", "https://")):
    print(
        f"ERROR: backend_base_url must start with http:// – got: {BACKEND_BASE!r}\n"
        "  Fix config.json: \"backend_base_url\": \"http://172.20.10.5:8000\""
    )
    sys.exit(1)

SCAN_COOLDOWN  = float(_cfg.get("scan_cooldown_seconds", 3.0))
FETCH_INTERVAL = float(_cfg.get("fetch_interval_seconds", 0.5))
HTTP_TIMEOUT   = float(_cfg.get("http_timeout_seconds", 5.0))

# ── Logging ───────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%H:%M:%S",
    handlers=[logging.StreamHandler(sys.stdout)],
)
log = logging.getLogger(__name__)

# ── URLs ──────────────────────────────────────────────────────────────────
CAM_URL      = f"{ESP32_BASE}/cam-lo.jpg"
VALIDATE_URL = f"{BACKEND_BASE}/api/qr/validate"
OPEN_URL     = f"{ESP32_BASE}/open"
INVALID_URL  = f"{ESP32_BASE}/invalid"

# ── State ─────────────────────────────────────────────────────────────────
_last_payload: str  = ""
_last_scan_ts: float = 0.0

qr_detector = cv2.QRCodeDetector()


def fetch_frame() -> np.ndarray | None:
    """Fetch a JPEG from the ESP32-CAM and decode it to a numpy array."""
    try:
        resp = requests.get(CAM_URL, timeout=HTTP_TIMEOUT)
        resp.raise_for_status()
        img_arr = np.frombuffer(resp.content, dtype=np.uint8)
        frame   = cv2.imdecode(img_arr, cv2.IMREAD_COLOR)
        return frame
    except requests.exceptions.ConnectionError:
        log.warning("ESP32-CAM unreachable at %s", CAM_URL)
        return None
    except requests.exceptions.Timeout:
        log.warning("Timeout fetching frame from ESP32-CAM")
        return None
    except Exception as exc:
        log.error("Unexpected error fetching frame: %s", exc)
        return None


def detect_qr(frame: np.ndarray) -> str | None:
    """
    Run OpenCV QRCodeDetector on the frame.
    Returns the decoded string or None.
    """
    try:
        data, bbox, _ = qr_detector.detectAndDecode(frame)
        return data if data else None
    except Exception as exc:
        log.error("QR detection error: %s", exc)
        return None


def validate_payload(payload: str) -> dict:
    """POST the QR payload to the backend for validation."""
    try:
        resp = requests.post(
            VALIDATE_URL,
            json={"payload": payload},
            timeout=HTTP_TIMEOUT,
        )
        resp.raise_for_status()
        return resp.json()
    except requests.exceptions.ConnectionError:
        log.error("Backend unreachable at %s", BACKEND_BASE)
        return {"status": "error", "reason": "backend_unreachable"}
    except requests.exceptions.Timeout:
        log.error("Backend validation request timed out")
        return {"status": "error", "reason": "timeout"}
    except Exception as exc:
        log.error("Validation error: %s", exc)
        return {"status": "error", "reason": str(exc)}


def command_esp32(url: str, label: str) -> None:
    """Send a command GET request to the ESP32-CAM (fire-and-forget)."""
    try:
        resp = requests.get(url, timeout=HTTP_TIMEOUT)
        log.info("ESP32-CAM %s → HTTP %d", label, resp.status_code)
    except Exception as exc:
        log.error("ESP32-CAM command '%s' failed: %s", label, exc)


def is_cooldown_active(payload: str) -> bool:
    """Returns True if the same payload was scanned within SCAN_COOLDOWN seconds."""
    global _last_payload, _last_scan_ts
    now = time.monotonic()
    if payload == _last_payload and (now - _last_scan_ts) < SCAN_COOLDOWN:
        return True
    return False


def process_qr(payload: str) -> None:
    """Validate the QR payload and command the door accordingly."""
    global _last_payload, _last_scan_ts

    log.info("QR detected: %s", payload)

    result = validate_payload(payload)
    status = result.get("status", "error")

    if status == "granted":
        log.info("✓ Access GRANTED – opening door")
        command_esp32(OPEN_URL, "/open")
    elif status == "denied":
        reason = result.get("reason", "unknown")
        log.warning("✗ Access DENIED – reason: %s", reason)
        command_esp32(INVALID_URL, "/invalid")
    else:
        log.error("Backend error – not commanding door")

    # Update cooldown state regardless of outcome
    _last_payload  = payload
    _last_scan_ts  = time.monotonic()


def main() -> None:
    log.info("=== Smart Door QR Scanner starting ===")
    log.info("ESP32-CAM  : %s", ESP32_BASE)
    log.info("Backend    : %s", BACKEND_BASE)
    log.info("Cooldown   : %.1f s", SCAN_COOLDOWN)
    log.info("Fetch rate : %.1f s", FETCH_INTERVAL)
    log.info("--------------------------------------")

    consecutive_errors = 0
    MAX_CONSECUTIVE_ERRORS = 10

    while True:
        frame = fetch_frame()

        if frame is None:
            consecutive_errors += 1
            if consecutive_errors >= MAX_CONSECUTIVE_ERRORS:
                log.error("Too many consecutive camera errors. Sleeping 10 s...")
                time.sleep(10)
                consecutive_errors = 0
            else:
                time.sleep(FETCH_INTERVAL * 2)
            continue

        consecutive_errors = 0

        payload = detect_qr(frame)

        if payload and payload.startswith("SMART_DOOR_QR|"):
            if not is_cooldown_active(payload):
                process_qr(payload)
            else:
                log.debug("Cooldown active – skipping duplicate scan")

        time.sleep(FETCH_INTERVAL)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        log.info("Scanner stopped by user.")
