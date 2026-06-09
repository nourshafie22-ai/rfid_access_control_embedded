import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { initializeAuth, getAuth, Auth } from 'firebase/auth';
import { getFirestore, Firestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey:            'AIzaSyBQSzHtA1oUzTS0xH3rgrajXF_Vfv5DM4Y',
  authDomain:        'smart-dual-door-access.firebaseapp.com',
  projectId:         'smart-dual-door-access',
  storageBucket:     'smart-dual-door-access.firebasestorage.app',
  messagingSenderId: '347674547350',
  appId:             '1:347674547350:web:5d130fdf8d108a28f4deb7',
};

// Declared here, populated by initFirebase() which is called from App.tsx
// inside the component body — after the React Native runtime is fully ready.
export let app!:  FirebaseApp;
export let auth!: Auth;
export let db!:   Firestore;

let _ready = false;

export function initFirebase() {
  if (_ready) return;
  app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
  try {
    auth = initializeAuth(app);
  } catch {
    auth = getAuth(app);
  }
  db   = getFirestore(app);
  _ready = true;
}