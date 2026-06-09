"""
GET  /api/door/status  – returns live status of both doors from Firestore
POST /api/door/open    – commands ESP32-CAM to open the QR door
"""

import os
import httpx

from fastapi import APIRouter, HTTPException
from google.cloud.firestore_v1 import SERVER_TIMESTAMP

from firebase_init import get_db
from models import DoorOpenRequest

router = APIRouter()

# Default door list – shown when Firestore has no door documents yet
_DEFAULT_DOORS = [
    {"id": "rfid_door", "name": "RFID Door", "status": "closed"},
    {"id": "qr_door",   "name": "QR Door",   "status": "closed"},
]


@router.get("/status")
async def door_status():
    """Return current status of all doors from Firestore."""
    db = get_db()
    docs = list(db.collection("doors").stream())
    if not docs:
        return _DEFAULT_DOORS
    result = []
    for doc in docs:
        d = doc.to_dict()
        result.append({
            "id":     d.get("id",     doc.id),
            "name":   d.get("name",   "Unknown Door"),
            "status": d.get("status", "unknown"),
        })
    return result


@router.post("/open")
async def door_open(req: DoorOpenRequest):
    esp32_url = os.getenv("ESP32_CAM_BASE_URL", "http://192.168.1.100")

    # Log the manual open event
    db = get_db()
    db.collection("events").add({
        "doorId":    req.doorId,
        "type":      "DOOR_OPENED",
        "message":   f"Manual door open – reason: {req.reason}",
        "uidOrQr":   "",
        "createdAt": SERVER_TIMESTAMP,
    })

    # Command the ESP32-CAM
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(f"{esp32_url}/open")
            return {"status": "sent", "esp32_response": resp.text}
    except httpx.RequestError as exc:
        raise HTTPException(status_code=503, detail=f"ESP32-CAM unreachable: {exc}")
