import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { collection, addDoc, serverTimestamp, Timestamp } from 'firebase/firestore';
import * as Crypto from 'expo-crypto';
import { auth, db } from '../config/firebase';

const QR_LIFETIME_SECONDS = 60;

export default function QRAccessScreen() {
  const [qrValue,    setQrValue]    = useState<string | null>(null);
  const [expiresAt,  setExpiresAt]  = useState<number>(0);    // Date.now() + 60000
  const [remaining,  setRemaining]  = useState<number>(0);    // seconds left
  const [generating, setGenerating] = useState(false);
  const [expired,    setExpired]    = useState(false);

  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const clearTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const startCountdown = (expiresMs: number) => {
    clearTimer();
    setExpired(false);

    timerRef.current = setInterval(() => {
      const secs = Math.ceil((expiresMs - Date.now()) / 1000);
      if (secs <= 0) {
        setRemaining(0);
        setExpired(true);
        clearTimer();
      } else {
        setRemaining(secs);
      }
    }, 500);
  };

  useEffect(() => { return clearTimer; }, []);

  const generateQR = async () => {
    const user = auth.currentUser;
    if (!user) {
      Alert.alert('Not authenticated', 'Please log in first.');
      return;
    }

    setGenerating(true);
    setQrValue(null);
    setExpired(false);
    clearTimer();

    try {
      const token = await Crypto.randomUUID();
      const now   = Date.now();
      const expMs = now + QR_LIFETIME_SECONDS * 1000;

      await addDoc(collection(db, 'qr_sessions'), {
        token,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        expiresAt: Timestamp.fromDate(new Date(expMs)),
        used:      false,
        status:    'active',
      });

      setQrValue(`SMART_DOOR_QR|${token}`);
      setExpiresAt(expMs);
      startCountdown(expMs);
    } catch (err: any) {
      Alert.alert('Error', 'Failed to generate QR: ' + (err?.message ?? 'unknown'));
    } finally {
      setGenerating(false);
    }
  };

  const timerColor =
    remaining > 30 ? '#00e676' :
    remaining > 10 ? '#ffb300' : '#ff5252';

  return (
    <View style={styles.container}>
      <Text style={styles.title}>QR Door Access</Text>
      <Text style={styles.subtitle}>Generate a one-time QR code to open Door 2</Text>

      {/* QR display area */}
      <View style={styles.qrWrap}>
        {generating ? (
          <ActivityIndicator color="#00e676" size="large" />
        ) : qrValue && !expired ? (
          <View style={styles.qrBox}>
            <QRCode
              value={qrValue}
              size={220}
              color="#ffffff"
              backgroundColor="#161616"
            />
            <View style={styles.timerWrap}>
              <Text style={[styles.timerText, { color: timerColor }]}>
                Expires in {remaining}s
              </Text>
              <View style={[styles.timerBar, { width: `${(remaining / QR_LIFETIME_SECONDS) * 100}%` as any, backgroundColor: timerColor }]} />
            </View>
          </View>
        ) : expired ? (
          <View style={styles.expiredBox}>
            <Text style={styles.expiredIcon}>⏱</Text>
            <Text style={styles.expiredText}>QR Expired</Text>
            <Text style={styles.expiredSub}>Generate a new one below</Text>
          </View>
        ) : (
          <View style={styles.placeholderBox}>
            <Text style={styles.placeholderIcon}>📱</Text>
            <Text style={styles.placeholderText}>No QR generated yet</Text>
          </View>
        )}
      </View>

      {/* Info */}
      {qrValue && !expired && (
        <View style={styles.infoCard}>
          <Text style={styles.infoText}>
            Show this QR code in front of the ESP32-CAM camera. The Python scanner will detect and validate it automatically.
          </Text>
        </View>
      )}

      {/* Generate button */}
      <TouchableOpacity
        style={[styles.genButton, generating && styles.genButtonDisabled]}
        onPress={generateQR}
        disabled={generating}
      >
        <Text style={styles.genButtonText}>
          {expired || !qrValue ? '⚡  Generate QR Code' : '🔄  Regenerate'}
        </Text>
      </TouchableOpacity>

      {/* Warning */}
      <Text style={styles.warn}>
        Each QR code is single-use and expires after {QR_LIFETIME_SECONDS} seconds.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container:       { flex: 1, backgroundColor: '#0a0a0a', padding: 20, alignItems: 'center' },
  title:           { fontSize: 22, fontWeight: '700', color: '#fff', marginTop: 20 },
  subtitle:        { fontSize: 13, color: '#555', marginTop: 6, textAlign: 'center' },
  qrWrap: {
    width: '100%', flex: 1, justifyContent: 'center', alignItems: 'center',
    marginVertical: 24,
  },
  qrBox:           { alignItems: 'center' },
  timerWrap:       { marginTop: 16, width: 220, alignItems: 'center' },
  timerText:       { fontSize: 14, fontWeight: '700', marginBottom: 6 },
  timerBar: {
    height: 4, borderRadius: 2, alignSelf: 'flex-start',
    backgroundColor: '#00e676', maxWidth: 220,
  },
  expiredBox:      { alignItems: 'center' },
  expiredIcon:     { fontSize: 48 },
  expiredText:     { color: '#ff5252', fontSize: 18, fontWeight: '700', marginTop: 10 },
  expiredSub:      { color: '#555', fontSize: 13, marginTop: 4 },
  placeholderBox:  { alignItems: 'center' },
  placeholderIcon: { fontSize: 64, marginBottom: 12 },
  placeholderText: { color: '#333', fontSize: 15 },
  infoCard: {
    backgroundColor: '#161616', borderRadius: 12, padding: 14, marginBottom: 16,
    borderWidth: 1, borderColor: '#222', width: '100%',
  },
  infoText:        { color: '#777', fontSize: 13, lineHeight: 19, textAlign: 'center' },
  genButton: {
    backgroundColor: '#00e676', borderRadius: 12,
    paddingVertical: 15, paddingHorizontal: 40, width: '100%',
    alignItems: 'center',
  },
  genButtonDisabled: { opacity: 0.5 },
  genButtonText:   { color: '#0a0a0a', fontSize: 16, fontWeight: '700' },
  warn:            { color: '#333', fontSize: 11, marginTop: 14, textAlign: 'center' },
});
