"""
Async email sending via aiosmtplib (STARTTLS).
If SMTP credentials are missing or sending fails, logs a warning and returns False.
The backend never crashes due to email issues.
"""

import os
import logging
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from dotenv import load_dotenv

load_dotenv()

log = logging.getLogger(__name__)

SMTP_HOST   = os.getenv("SMTP_HOST", "")
SMTP_PORT   = int(os.getenv("SMTP_PORT", "587"))
SMTP_USER   = os.getenv("SMTP_USER", "")
SMTP_PASS   = os.getenv("SMTP_PASS", "")
ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "")

# Try importing aiosmtplib; if not installed, email is simply disabled
try:
    import aiosmtplib as _aiosmtplib
    _SMTP_AVAILABLE = True
except ImportError:
    _aiosmtplib = None  # type: ignore
    _SMTP_AVAILABLE = False
    log.warning("[EMAIL] aiosmtplib not installed – email alerts disabled")


async def send_alarm_email(subject: str, body: str) -> bool:
    """
    Send a plain-text alarm email to ADMIN_EMAIL.
    Returns True on success, False (without raising) on any failure.
    """
    if not _SMTP_AVAILABLE:
        log.warning("[EMAIL] aiosmtplib unavailable – skipping email")
        return False

    if not all([SMTP_HOST, SMTP_USER, SMTP_PASS, ADMIN_EMAIL]):
        log.warning("[EMAIL] SMTP credentials incomplete – skipping email")
        return False

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"]    = SMTP_USER
    msg["To"]      = ADMIN_EMAIL

    html_body = (
        "<html><body>"
        "<h2 style='color:#cc0000;'>Smart Door Alarm</h2>"
        f"<pre style='background:#f5f5f5;padding:12px;'>{body}</pre>"
        "<p style='color:#888;font-size:12px;'>Smart Dual Door Access Control System</p>"
        "</body></html>"
    )
    msg.attach(MIMEText(body,      "plain"))
    msg.attach(MIMEText(html_body, "html"))

    try:
        await _aiosmtplib.send(
            msg,
            hostname=SMTP_HOST,
            port=SMTP_PORT,
            username=SMTP_USER,
            password=SMTP_PASS,
            start_tls=True,
        )
        log.info("[EMAIL] Alarm email sent to %s", ADMIN_EMAIL)
        return True
    except Exception as exc:
        log.warning("[EMAIL] Failed to send email: %s", exc)
        return False
