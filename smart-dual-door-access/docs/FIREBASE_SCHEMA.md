# Firestore Schema – Smart Dual Door Access Control

## Collection: `users`

Stores registered users. Create manually or via Firebase Auth trigger.

```
users/{uid}
  uid:    string   – matches Firebase Auth UID
  name:   string   – display name
  email:  string   – email address
  role:   string   – "admin" | "user"
  active: boolean  – if false, QR access is denied for this user
```

**How to seed an admin user:**
1. Create user in Firebase Console → Authentication → Users
2. Note the UID
3. In Firestore Console → users → Add document (ID = UID) with fields above

---

## Collection: `qr_sessions`

Created by the mobile app when a user generates a QR code.

```
qr_sessions/{autoId}
  token:     string    – UUID v4 (e.g. "550e8400-e29b-41d4...")
  createdBy: string    – Firebase Auth UID of the user
  createdAt: Timestamp – server timestamp
  expiresAt: Timestamp – createdAt + 60 seconds
  used:      boolean   – set to true when successfully scanned
  status:    string    – "active" | "used" | "expired"
  usedAt?:   Timestamp – set when used=true
```

QR code value (shown in app): `SMART_DOOR_QR|<token>`

---

## Collection: `events`

Every RFID/QR access attempt is appended here by the backend.

```
events/{autoId}
  doorId:    string    – "rfid_door" | "qr_door"
  type:      string    – see Event Types below
  message:   string    – human-readable description
  uidOrQr:   string    – card UID or QR token
  createdAt: Timestamp – server timestamp
```

**Event types:**

| Type | Door | Trigger |
|------|------|---------|
| `RFID_GRANTED` | rfid_door | Authorised card read |
| `RFID_DENIED` | rfid_door | Unauthorised card read |
| `QR_GRANTED` | qr_door | Valid QR scanned |
| `QR_DENIED` | qr_door | Invalid/expired/used QR |
| `DOOR_OPENED` | either | Manual open from backend/app |

---

## Collection: `alarms`

Created by backend when threshold exceeded (3 wrong attempts).

```
alarms/{autoId}
  doorId:         string    – "rfid_door" | "qr_door"
  type:           string    – "RFID_ALARM" | "QR_ALARM"
  reason:         string    – detailed reason string
  attempts:       number    – always 3
  status:         string    – "active" | "acknowledged"
  createdAt:      Timestamp
  acknowledgedBy: string | null  – Firebase Auth UID of admin who acked
  acknowledgedAt?: Timestamp
```

---

## Collection: `doors`

Real-time status of each door. Updated by backend on every event.

```
doors/{autoId}
  id:       string    – "rfid_door" | "qr_door"
  name:     string    – "RFID Door" | "QR Door"
  status:   string    – "closed" | "open" | "alarm" | "offline"
  lastSeen: Timestamp – last update time
```

---

## Firestore Security Rules (recommended minimum)

Paste these into Firebase Console → Firestore → Rules:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    // Authenticated users can read all collections
    match /{document=**} {
      allow read: if request.auth != null;
    }

    // Only authenticated users can write qr_sessions (their own)
    match /qr_sessions/{docId} {
      allow create: if request.auth != null
                    && request.resource.data.createdBy == request.auth.uid;
      allow update, delete: if false;  // backend service account only
    }

    // Backend writes events/alarms/doors via service account (Admin SDK bypasses rules)
    match /events/{docId}   { allow write: if false; }
    match /alarms/{docId}   {
      // Admin users can update (acknowledge) alarms
      allow update: if request.auth != null
                    && request.resource.data.status == 'acknowledged';
      allow create, delete: if false;
    }
    match /doors/{docId}    { allow write: if false; }
    match /users/{uid}      {
      allow read:  if request.auth != null && request.auth.uid == uid;
      allow write: if false;
    }
  }
}
```

---

## Indexes required

Go to Firebase Console → Firestore → Indexes and create:

| Collection | Fields | Order |
|------------|--------|-------|
| events | doorId ASC, createdAt DESC | Composite |
| events | createdAt ASC | Single field (auto-created) |
| alarms | status ASC, createdAt DESC | Composite |
| qr_sessions | token ASC | Single field |

The mobile app uses `onSnapshot` with `orderBy` + `where` which requires composite indexes.
Firestore will print direct links to create missing indexes in the console error log on first run.
