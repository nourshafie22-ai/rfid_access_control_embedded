"""
POST /api/rfid/event
Receives raw UART messages relayed by ESP32-CAM from STM32 Blue Pill.

Expected message formats
────────────────────────
  RFID_GRANTED:43 56 C5 AA          → access granted, UID = "43 56 C5 AA"
  RFID_DENIED:AB CD EF 01           → access denied,  UID = "AB CD EF 01"
  ALARM:RFID:3_WRONG_ATTEMPTS:UID   → 3 consecutive wrong UIDs → alarm
"""

import logging
from datetime import datetime, timezone

from fastapi import APIRouter
from google.cloud.firestore_v1 import SERVER_TIMESTAMP

from firebase_init import get_db
from email_service import send_alarm_email
from models import RFIDEventRequest

log = logging.getLogger(__name__)

router = APIRouter()

DOOR_ID   = "rfid_door"
DOOR_NAME = "RFID Door"


# ── helpers ──────────────────────────────────────────────────────────────────

def _log_event(db, event_type: str, message: str, uid: str = "") -> None:
    db.collection("events").add({
        "doorId":    DOOR_ID,
        "type":      event_type,
        "message":   message,
        "uidOrQr":   uid,
        "createdAt": SERVER_TIMESTAMP,
    })


def _update_door(db, status: str) -> None:
    docs = db.collection("doors").where("id", "==", DOOR_ID).limit(1).stream()
    for doc in docs:
        doc.reference.update({"status": status, "lastSeen": SERVER_TIMESTAMP})
        return
    db.collection("doors").add({
        "id":       DOOR_ID,
        "name":     DOOR_NAME,
        "status":   status,
        "lastSeen": SERVER_TIMESTAMP,
    })


async def _create_alarm(db, reason: str, uid: str, attempts: int) -> None:
    db.collection("alarms").add({
        "doorId":         DOOR_ID,
        "type":           "RFID_ALARM",
        "reason":         reason,
        "attempts":       attempts,
        "status":         "active",
        "createdAt":      SERVER_TIMESTAMP,
        "acknowledgedBy": None,
    })
    _update_door(db, "alarm")
    await send_alarm_email(
        subject="[ALARM] Smart Door – RFID wrong attempts",
        body=(
            f"Door: {DOOR_NAME}\n"
            f"Reason: {reason}\n"
            f"Last UID: {uid}\n"
            f"Time: {datetime.now(timezone.utc).isoformat()}"
        ),
    )


# ── endpoint ─────────────────────────────────────────────────────────────────

@router.post("/event")
async def rfid_event(req: RFIDEventRequest):
    msg = req.message.strip()
    db  = get_db()

    # ── RFID_GRANTED:43 56 C5 AA ─────────────────────────────────────────
    if msg.startswith("RFID_GRANTED:"):
        uid = msg.split(":", 1)[1].strip()
        _log_event(db, "RFID_GRANTED", f"RFID access granted – UID: {uid}", uid)
        _update_door(db, "open")
        log.info("[RFID] GRANTED uid=%s", uid)
        return {"status": "logged", "type": "RFID_GRANTED", "uid": uid}

    # ── RFID_DENIED:AB CD EF 01 ──────────────────────────────────────────
    if msg.startswith("RFID_DENIED:"):
        uid = msg.split(":", 1)[1].strip()
        _log_event(db, "RFID_DENIED", f"RFID access denied – UID: {uid}", uid)
        _update_door(db, "closed")
        log.info("[RFID] DENIED uid=%s", uid)
        return {"status": "logged", "type": "RFID_DENIED", "uid": uid}

    # ── ALARM:RFID:3_WRONG_ATTEMPTS:AB CD EF 01 ──────────────────────────
    if msg.startswith("ALARM:RFID:"):
        parts = msg.split(":", 3)  # ["ALARM", "RFID", "3_WRONG_ATTEMPTS", "uid"]
        reason_code = parts[2] if len(parts) > 2 else "UNKNOWN"
        uid         = parts[3].strip() if len(parts) > 3 else ""
        reason      = f"RFID: {reason_code.replace('_', ' ')} – last UID: {uid}"
        _log_event(db, "RFID_ALARM", reason, uid)
        await _create_alarm(db, reason, uid, attempts=3)
        log.warning("[RFID] ALARM reason=%s uid=%s", reason_code, uid)
        return {"status": "alarm_created", "type": "RFID_ALARM", "uid": uid}

    # ── Unknown format ───────────────────────────────────────────────────
    log.warning("[RFID] Unrecognised message: %s", msg[:120])
    _log_event(db, "RFID_UNKNOWN", f"Unknown UART message: {msg[:120]}")
    return {"status": "unknown", "message": msg[:120]}
