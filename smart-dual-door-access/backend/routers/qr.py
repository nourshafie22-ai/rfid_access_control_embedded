"""
POST /api/qr/create   – mobile app requests a new QR token (backend writes to Firestore)
POST /api/qr/validate – Python scanner validates a scanned QR token
"""

import uuid
from datetime import datetime, timezone, timedelta

from fastapi import APIRouter
from google.cloud.firestore_v1 import SERVER_TIMESTAMP

from firebase_init import get_db
from email_service import send_alarm_email
from models import QRCreateRequest, QRValidateRequest, QRValidateResponse

router = APIRouter()

# In-memory wrong-attempt counter (resets on server restart; fine for this project)
_wrong_attempts: int = 0
MAX_QR_ATTEMPTS: int = 3


async def _log_event(door_id: str, event_type: str, message: str, uid_or_qr: str = "") -> None:
    db = get_db()
    db.collection("events").add({
        "doorId":    door_id,
        "type":      event_type,
        "message":   message,
        "uidOrQr":   uid_or_qr,
        "createdAt": SERVER_TIMESTAMP,
    })


async def _update_door_status(door_id: str, status: str) -> None:
    db = get_db()
    docs = db.collection("doors").where("id", "==", door_id).limit(1).stream()
    for doc in docs:
        doc.reference.update({"status": status, "lastSeen": SERVER_TIMESTAMP})
        return
    # Create if not exists
    db.collection("doors").add({
        "id":       door_id,
        "name":     "QR Door" if door_id == "qr_door" else "RFID Door",
        "status":   status,
        "lastSeen": SERVER_TIMESTAMP,
    })


@router.post("/create")
async def create_qr(req: QRCreateRequest):
    """
    Called by the mobile app. Creates a 60-second single-use QR session in Firestore
    and returns the token + full QR payload for display.
    """
    token      = str(uuid.uuid4())
    now_utc    = datetime.now(timezone.utc)
    expires_at = now_utc + timedelta(seconds=60)

    db = get_db()
    db.collection("qr_sessions").add({
        "token":     token,
        "createdBy": req.userId,
        "createdAt": now_utc,
        "expiresAt": expires_at,
        "used":      False,
        "status":    "active",
    })

    return {
        "token":          token,
        "payload":        f"SMART_DOOR_QR|{token}",
        "expiresAt":      expires_at.isoformat(),
        "expiresInSeconds": 60,
    }


@router.post("/validate", response_model=QRValidateResponse)
async def validate_qr(req: QRValidateRequest):
    global _wrong_attempts

    payload = req.payload.strip()

    # ── Format check ─────────────────────────────────────────────────────
    if not payload.startswith("SMART_DOOR_QR|"):
        _wrong_attempts += 1
        await _log_event("qr_door", "QR_DENIED", "Invalid QR format", payload[:50])
        await _handle_wrong_attempts(payload)
        return QRValidateResponse(status="denied", granted=False, reason="invalid_format")

    token = payload.split("|", 1)[1]

    db = get_db()

    # ── Look up session ────────────────────────────────────────────────────
    results = db.collection("qr_sessions").where("token", "==", token).limit(1).stream()
    session = None
    session_ref = None
    for doc in results:
        session = doc.to_dict()
        session_ref = doc.reference
        break

    if session is None:
        _wrong_attempts += 1
        await _log_event("qr_door", "QR_DENIED", "Token not found", token)
        await _handle_wrong_attempts(token)
        return QRValidateResponse(status="denied", granted=False, reason="token_not_found")

    # ── Already used ──────────────────────────────────────────────────────
    if session.get("used"):
        _wrong_attempts += 1
        await _log_event("qr_door", "QR_DENIED", "Token already used", token)
        await _handle_wrong_attempts(token)
        return QRValidateResponse(status="denied", granted=False, reason="token_already_used")

    # ── Expiry ─────────────────────────────────────────────────────────────
    expires_at = session.get("expiresAt")
    if expires_at:
        # Firestore Timestamp → datetime
        if hasattr(expires_at, "timestamp"):
            expires_dt = datetime.fromtimestamp(expires_at.timestamp(), tz=timezone.utc)
        else:
            expires_dt = expires_at.replace(tzinfo=timezone.utc)
        if datetime.now(timezone.utc) > expires_dt:
            _wrong_attempts += 1
            await _log_event("qr_door", "QR_DENIED", "Token expired", token)
            await _handle_wrong_attempts(token)
            return QRValidateResponse(status="denied", granted=False, reason="token_expired")

    # ── User active check ─────────────────────────────────────────────────
    created_by = session.get("createdBy", "")
    if created_by:
        user_doc = db.collection("users").document(created_by).get()
        if not user_doc.exists or not user_doc.to_dict().get("active", False):
            _wrong_attempts += 1
            await _log_event("qr_door", "QR_DENIED", "User inactive", token)
            await _handle_wrong_attempts(token)
            return QRValidateResponse(status="denied", granted=False, reason="user_inactive")

    # ── Grant access ───────────────────────────────────────────────────────
    session_ref.update({
        "used":   True,
        "status": "used",
        "usedAt": SERVER_TIMESTAMP,
    })

    _wrong_attempts = 0  # reset counter on success

    await _log_event("qr_door", "QR_GRANTED", "QR access granted", token)
    await _update_door_status("qr_door", "open")

    return QRValidateResponse(status="granted", granted=True)


async def _handle_wrong_attempts(context: str) -> None:
    global _wrong_attempts
    if _wrong_attempts >= MAX_QR_ATTEMPTS:
        db = get_db()
        db.collection("alarms").add({
            "doorId":   "qr_door",
            "type":     "QR_ALARM",
            "reason":   f"3 consecutive wrong QR attempts. Last: {context[:80]}",
            "attempts": MAX_QR_ATTEMPTS,
            "status":   "active",
            "createdAt": SERVER_TIMESTAMP,
            "acknowledgedBy": None,
        })
        await _update_door_status("qr_door", "alarm")
        await send_alarm_email(
            subject="[ALARM] Smart Door – 3 wrong QR attempts",
            body=(
                f"Door: QR Door\n"
                f"Reason: 3 consecutive wrong QR scans\n"
                f"Last QR context: {context}\n"
                f"Time: {datetime.now(timezone.utc).isoformat()}"
            ),
        )
        _wrong_attempts = 0
