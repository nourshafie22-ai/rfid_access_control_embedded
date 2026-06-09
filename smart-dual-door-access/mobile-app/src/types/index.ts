import { Timestamp } from 'firebase/firestore';

// ── Firestore document types ───────────────────────────────────────────────

export interface UserDoc {
  uid:    string;
  name:   string;
  email:  string;
  role:   'admin' | 'user';
  active: boolean;
}

export interface QrSession {
  id?:       string;
  token:     string;
  createdBy: string;
  createdAt: Timestamp;
  expiresAt: Timestamp;
  used:      boolean;
  status:    'active' | 'used' | 'expired';
}

export interface DoorEvent {
  id?:       string;
  doorId:    'rfid_door' | 'qr_door';
  type:      'RFID_GRANTED' | 'RFID_DENIED' | 'QR_GRANTED' | 'QR_DENIED' | 'DOOR_OPENED';
  message:   string;
  uidOrQr:   string;
  createdAt: Timestamp;
}

export interface Alarm {
  id?:            string;
  doorId:         string;
  type:           string;
  reason:         string;
  attempts:       number;
  status:         'active' | 'acknowledged';
  createdAt:      Timestamp;
  acknowledgedBy: string | null;
}

export interface Door {
  id:       string;
  name:     string;
  status:   'closed' | 'open' | 'alarm' | 'offline';
  lastSeen: Timestamp;
}

// ── Navigation types ───────────────────────────────────────────────────────

export type AuthStackParamList = {
  Login: undefined;
};

export type MainTabParamList = {
  Dashboard: undefined;
  QR:        undefined;
  Events:    undefined;
  Alarms:    undefined;
  Settings:  undefined;
};
