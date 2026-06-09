"""
POST /api/alarms                – create alarm document
POST /api/alarms/{alarm_id}/ack – acknowledge an alarm (alarm_id as path param)
"""

from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException
from google.cloud.firestore_v1 import SERVER_TIMESTAMP

from firebase_init import get_db
from email_service import send_alarm_email
from models import AlarmRequest, AlarmAckRequest

router = APIRouter()


@router.post("")
async def create_alarm(req: AlarmRequest):
    db = get_db()
    ts  = datetime.now(timezone.utc).isoformat()

    doc_ref = db.collection("alarms").add({
        "doorId":         req.doorId,
        "type":           req.type,
        "reason":         req.reason,
        "attempts":       req.attempts,
        "status":         "active",
        "createdAt":      SERVER_TIMESTAMP,
        "acknowledgedBy": None,
    })

    # Update door status
    _set_door_alarm(req.doorId, db)

    # Send email alert
    await send_alarm_email(
        subject=f"[ALARM] Smart Door – {req.type} on {req.doorId}",
        body=(
            f"Door  : {req.doorId}\n"
            f"Type  : {req.type}\n"
            f"Reason: {req.reason}\n"
            f"Attempts: {req.attempts}\n"
            f"Time  : {ts}"
        ),
    )

    return {"status": "alarm_created", "id": doc_ref[1].id}


@router.post("/{alarm_id}/ack")
async def acknowledge_alarm(alarm_id: str, req: AlarmAckRequest):
    db = get_db()
    alarm_ref = db.collection("alarms").document(alarm_id)
    alarm_doc = alarm_ref.get()

    if not alarm_doc.exists:
        raise HTTPException(status_code=404, detail="Alarm not found")

    alarm_ref.update({
        "status":         "acknowledged",
        "acknowledgedBy": req.userId,
        "acknowledgedAt": SERVER_TIMESTAMP,
    })

    # If no more active alarms for the door, set status back to closed
    data = alarm_doc.to_dict()
    door_id = data.get("doorId", "")
    active = db.collection("alarms").where("doorId", "==", door_id).where("status", "==", "active").stream()
    remaining = sum(1 for _ in active)
    if remaining == 0:
        _set_door_status(door_id, "closed", db)

    return {"status": "acknowledged"}


def _set_door_alarm(door_id: str, db) -> None:
    _set_door_status(door_id, "alarm", db)


def _set_door_status(door_id: str, status: str, db) -> None:
    docs = db.collection("doors").where("id", "==", door_id).limit(1).stream()
    for doc in docs:
        doc.reference.update({"status": status, "lastSeen": SERVER_TIMESTAMP})
        return
    db.collection("doors").add({
        "id":       door_id,
        "name":     "QR Door" if "qr" in door_id else "RFID Door",
        "status":   status,
        "lastSeen": SERVER_TIMESTAMP,
    })
