"""
POST /api/events  – generic event log endpoint
"""

from fastapi import APIRouter
from google.cloud.firestore_v1 import SERVER_TIMESTAMP

from firebase_init import get_db
from models import EventRequest

router = APIRouter()


@router.post("")
async def create_event(req: EventRequest):
    db = get_db()
    doc_ref = db.collection("events").add({
        "doorId":    req.doorId,
        "type":      req.type,
        "message":   req.message,
        "uidOrQr":   req.uidOrQr or "",
        "createdAt": SERVER_TIMESTAMP,
    })
    return {"status": "logged", "id": doc_ref[1].id}
