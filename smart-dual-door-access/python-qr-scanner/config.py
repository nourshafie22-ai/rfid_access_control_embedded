"""
Configuration for QR scanner.
Copy .env.example → .env and fill in values.
"""

import os
from dotenv import load_dotenv

load_dotenv()

# ESP32-CAM base URL (no trailing slash)
ESP32_IP: str = os.getenv("ESP32_IP", "http://192.168.1.100")

# FastAPI backend base URL
BACKEND_URL: str = os.getenv("BACKEND_URL", "http://127.0.0.1:8000")

# Seconds to wait before the same payload can be scanned again
SCAN_COOLDOWN: float = float(os.getenv("SCAN_COOLDOWN", "3.0"))

# Delay between image fetches (seconds)
FETCH_INTERVAL: float = float(os.getenv("FETCH_INTERVAL", "0.4"))

# HTTP request timeout (seconds)
HTTP_TIMEOUT: float = float(os.getenv("HTTP_TIMEOUT", "5.0"))
