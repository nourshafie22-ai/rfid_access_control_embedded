"""
POST /api/email/alarm
Manually trigger an alarm email (e.g. from mobile app or test).
"""

from fastapi import APIRouter

from email_service import send_alarm_email
from models import EmailAlarmRequest

router = APIRouter()


@router.post("/alarm")
async def email_alarm(req: EmailAlarmRequest):
    success = await send_alarm_email(req.subject, req.body)
    return {"status": "sent" if success else "failed"}
