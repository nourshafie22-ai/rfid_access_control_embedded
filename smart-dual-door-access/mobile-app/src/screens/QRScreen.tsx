import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { auth } from '../services/firebase';
import { useSettings } from '../hooks/useSettings';

interface QRSession {
  payload:        string;
  expiresInSeconds: number;
}

export default function QRScreen() {
  const { settings } = useSettings();
  const [session,     setSession]     = useState<QRSession | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [loading,     setLoading]     = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const generateQR = useCallback(async () => {
    const user = auth.currentUser;
    if (!user) {
      Alert.alert('Error', 'You must be logged in to generate a QR code.');
      return;
    }

    const backendUrl = settings.backendUrl?.trim();
    if (!backendUrl) {
      Alert.alert('No Backend URL', 'Set your backend URL in Settings first.');
      return;
    }

    setLoading(true);
    clearTimer();
    setSession(null);

    try {
      const resp = await fetch(`${backendUrl}/api/qr/create`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ userId: user.uid }),
      });

      if (!resp.ok) {
        const err = await resp.text();
        throw new Error(err || `HTTP ${resp.status}`);
      }

      const data = await resp.json();
      const ttl  = data.expiresInSeconds ?? 60;

      setSession({ payload: data.payload, expiresInSeconds: ttl });
      setSecondsLeft(ttl);

      // Countdown
      timerRef.current = setInterval(() => {
        setSecondsLeft((s) => {
          if (s <= 1) {
            clearTimer();
            setSession(null);
            return 0;
          }
          return s - 1;
        });
      }, 1000);
    } catch (err: any) {
      Alert.alert('Error', err?.message ?? 'Failed to generate QR code.');
    } finally {
      setLoading(false);
    }
  }, [settings.backendUrl]);

  // Clean up timer on unmount
  useEffect(() => () => clearTimer(), []);

  const isExpired = !session || secondsLeft === 0;

  return (
    <View style={styles.container}>
      <Text style={styles.title}>QR Door Access</Text>
      <Text style={styles.subtitle}>Generate a one-time 60-second QR code</Text>

      {loading ? (
        <View style={styles.qrArea}>
          <ActivityIndicator color="#00e676" size="large" />
          <Text style={styles.loadingText}>Requesting QR from server…</Text>
        </View>
      ) : session && !isExpired ? (
        <View style={styles.qrArea}>
          <View style={styles.qrFrame}>
            <QRCode
              value={session.payload}
              size={220}
              backgroundColor="#ffffff"
              color="#000000"
            />
          </View>

          {/* Countdown ring / text */}
          <View style={[
            styles.timerBadge,
            { backgroundColor: secondsLeft <= 10 ? '#ff525222' : '#00e67622' },
          ]}>
            <Text style={[
              styles.timerText,
              { color: secondsLeft <= 10 ? '#ff5252' : '#00e676' },
            ]}>
              {secondsLeft}s
            </Text>
          </View>

          <Text style={styles.timerLabel}>
            {secondsLeft <= 10 ? 'Expiring soon!' : 'Hold in front of the QR door camera'}
          </Text>
        </View>
      ) : (
        <View style={styles.qrArea}>
          <Text style={styles.placeholderIcon}>📱</Text>
          <Text style={styles.placeholderText}>
            {isExpired && !loading ? 'QR code expired.' : 'No QR generated yet.'}
          </Text>
          <Text style={styles.placeholderHint}>Tap the button below to generate one.</Text>
        </View>
      )}

      <TouchableOpacity
        style={[styles.btn, loading && styles.btnDisabled]}
        onPress={generateQR}
        disabled={loading}
      >
        <Text style={styles.btnText}>
          {session && !isExpired ? 'Regenerate QR' : 'Generate QR Code'}
        </Text>
      </TouchableOpacity>

      <Text style={styles.footnote}>
        Each code is single-use and expires in 60 seconds.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container:       { flex: 1, backgroundColor: '#0a0a0a', padding: 20, alignItems: 'center' },
  title:           { fontSize: 22, fontWeight: '700', color: '#fff', marginBottom: 4 },
  subtitle:        { fontSize: 12, color: '#555', marginBottom: 28 },

  qrArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  qrFrame: {
    padding: 16,
    backgroundColor: '#fff',
    borderRadius: 16,
    marginBottom: 20,
    shadowColor: '#00e676',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 6,
  },

  timerBadge: {
    borderRadius: 40,
    paddingHorizontal: 24,
    paddingVertical: 10,
    marginBottom: 12,
  },
  timerText:    { fontSize: 28, fontWeight: '800' },
  timerLabel:   { color: '#888', fontSize: 13, textAlign: 'center' },

  loadingText:  { color: '#555', marginTop: 16, fontSize: 13 },

  placeholderIcon:  { fontSize: 64, marginBottom: 16 },
  placeholderText:  { color: '#888', fontSize: 15, marginBottom: 6 },
  placeholderHint:  { color: '#444', fontSize: 12 },

  btn: {
    width: '100%',
    backgroundColor: '#00e676',
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
    marginBottom: 12,
  },
  btnDisabled: { opacity: 0.5 },
  btnText:     { color: '#0a0a0a', fontWeight: '700', fontSize: 15 },

  footnote: { color: '#333', fontSize: 11, textAlign: 'center' },
});
