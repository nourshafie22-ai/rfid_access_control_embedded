"""
Pydantic request / response models.
"""

from typing import Optional
from pydantic import BaseModel


# ── QR ────────────────────────────────────────────────────────────────────
class QRCreateRequest(BaseModel):
    userId: str              # Firebase Auth UID of the requesting user


class QRValidateRequest(BaseModel):
    payload: str             # full QR string: "SMART_DOOR_QR|<token>"


class QRValidateResponse(BaseModel):
    status:  str             # "granted" | "denied"
    granted: bool = False
    reason:  Optional[str] = None


# ── Events ────────────────────────────────────────────────────────────────
class EventRequest(BaseModel):
    doorId:   str            # "rfid_door" | "qr_door"
    type:     str            # RFID_GRANTED | RFID_DENIED | QR_GRANTED | QR_DENIED | DOOR_OPENED
    message:  str
    uidOrQr:  Optional[str] = None


# ── Alarms ───────────────────────────────────────────────────────────────
class AlarmRequest(BaseModel):
    doorId:   str
    type:     str            # RFID_ALARM | QR_ALARM
    reason:   str
    attempts: int = 3
    status:   str = "active"


class AlarmAckRequest(BaseModel):
    userId: str              # Firebase Auth UID of the acknowledging user


# ── RFID events (from ESP32-CAM UART relay) ───────────────────────────────
class RFIDEventRequest(BaseModel):
    message: str             # raw UART string, e.g. "RFID_GRANTED:43 56 C5 AA"


# ── Door open ─────────────────────────────────────────────────────────────
class DoorOpenRequest(BaseModel):
    doorId: str              # "qr_door" | "rfid_door"
    reason: Optional[str] = "manual"
