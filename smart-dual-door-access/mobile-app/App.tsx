import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { initFirebase } from './src/services/firebase';
import { AuthProvider } from './src/context/AuthContext';
import AppNavigator from './src/navigation/AppNavigator';

export default function App() {
  // Called here — inside the component, NOT at module level.
  // By the time React renders this function the RN runtime is fully ready,
  // so Firebase Auth initialises without the "runtime not ready" crash.
  initFirebase();

  return (
    <AuthProvider>
      <StatusBar style="light" backgroundColor="#0a0a0a" />
      <AppNavigator />
    </AuthProvider>
  );
}