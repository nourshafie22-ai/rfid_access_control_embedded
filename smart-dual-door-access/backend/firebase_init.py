"""
Firebase Admin SDK initialisation – singleton pattern.
Imported once; subsequent calls to get_db() return the cached client.
"""

import os
import sys
import firebase_admin
from firebase_admin import credentials, firestore
from dotenv import load_dotenv

load_dotenv()

_db = None


def init_firebase() -> None:
    if not firebase_admin._apps:
        sa_path = os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH", "serviceAccountKey.json")
        if not os.path.exists(sa_path):
            print(
                f"\n[FIREBASE ERROR] serviceAccountKey.json not found at '{sa_path}'.\n"
                "  1. Go to Firebase Console → Project Settings → Service Accounts\n"
                "  2. Click 'Generate new private key' and save it as:\n"
                "        backend/serviceAccountKey.json\n"
                "  3. Make sure backend/.env has:\n"
                "        FIREBASE_SERVICE_ACCOUNT_PATH=serviceAccountKey.json\n",
                file=sys.stderr,
            )
            sys.exit(1)
        cred = credentials.Certificate(sa_path)
        firebase_admin.initialize_app(cred)


def get_db():
    global _db
    if _db is None:
        init_firebase()
        _db = firestore.client()
    return _db
