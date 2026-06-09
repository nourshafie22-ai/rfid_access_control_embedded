"""
Smart Dual Door Access Control – FastAPI Backend
Run: uvicorn main:app --host 0.0.0.0 --port 8000 --reload
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from firebase_init import init_firebase
from routers import qr, events, alarms, rfid, door

# ── Initialise Firebase before anything else ──────────────────────────────
init_firebase()

# ── App ───────────────────────────────────────────────────────────────────
app = FastAPI(
    title="Smart Dual Door Access Control",
    description="Handles RFID + QR door events, Firestore logging, and email alerts.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],          # tighten for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ───────────────────────────────────────────────────────────────
app.include_router(qr.router,     prefix="/api/qr",     tags=["QR"])
app.include_router(events.router,  prefix="/api/events",  tags=["Events"])
app.include_router(alarms.router,  prefix="/api/alarms",  tags=["Alarms"])
app.include_router(rfid.router,    prefix="/api/rfid",    tags=["RFID"])
app.include_router(door.router,    prefix="/api/door",    tags=["Door"])


# ── Health check ──────────────────────────────────────────────────────────
@app.get("/health", tags=["Health"])
async def health():
    return {"status": "ok", "service": "smart-dual-door-backend"}
