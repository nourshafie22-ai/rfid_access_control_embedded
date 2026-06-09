import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from 'react-native';
import {
  collection,
  query,
  orderBy,
  onSnapshot,
} from 'firebase/firestore';
import { auth, db } from '../services/firebase';
import { useSettings } from '../hooks/useSettings';
import type { Alarm } from '../types';

export default function AlarmsScreen() {
  const [alarms,  setAlarms]  = useState<Alarm[]>([]);
  const [loading, setLoading] = useState(true);
  const [acking,  setAcking]  = useState<string | null>(null);
  const { settings } = useSettings();

  useEffect(() => {
    const q = query(collection(db, 'alarms'), orderBy('createdAt', 'desc'));
    const unsub = onSnapshot(q, (snap: any) => {
      setAlarms(snap.docs.map((d: any) => ({ id: d.id, ...d.data() } as Alarm)));
      setLoading(false);
    });
    return unsub;
  }, []);

  const acknowledge = async (alarmId: string) => {
    const user = auth.currentUser;
    if (!user) return;

    const backendUrl = settings.backendUrl?.trim();
    if (!backendUrl) {
      Alert.alert('No Backend URL', 'Set your backend URL in Settings first.');
      return;
    }

    Alert.alert('Acknowledge Alarm', 'Mark this alarm as acknowledged?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Acknowledge',
        style: 'destructive',
        onPress: async () => {
          setAcking(alarmId);
          try {
            const resp = await fetch(`${backendUrl}/api/alarms/${alarmId}/ack`, {
              method:  'POST',
              headers: { 'Content-Type': 'application/json' },
              body:    JSON.stringify({ userId: user.uid }),
            });
            if (!resp.ok) {
              const err = await resp.text();
              throw new Error(err || `HTTP ${resp.status}`);
            }
          } catch (err: any) {
            Alert.alert('Error', err?.message ?? 'Failed to acknowledge');
          } finally {
            setAcking(null);
          }
        },
      },
    ]);
  };

  const formatDateTime = (ts: any): string => {
    if (!ts) return '—';
    const d = ts.toDate?.() ?? new Date(ts);
    return d.toLocaleString([], {
      month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color="#00e676" size="large" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Alarms</Text>
      <Text style={styles.subtitle}>Active and historical security alarms</Text>

      {alarms.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyIcon}>✅</Text>
          <Text style={styles.emptyText}>No alarms recorded. System secure.</Text>
        </View>
      ) : (
        <FlatList
          data={alarms}
          keyExtractor={(item) => item.id!}
          contentContainerStyle={{ paddingBottom: 40 }}
          renderItem={({ item }) => {
            const isActive = item.status === 'active';
            return (
              <View style={[styles.card, isActive ? styles.cardActive : styles.cardAcked]}>
                {/* Header */}
                <View style={styles.cardHeader}>
                  <Text style={[styles.cardType, { color: isActive ? '#ff5252' : '#555' }]}>
                    {isActive ? '🚨' : '✅'} {item.type}
                  </Text>
                  <View style={[styles.statusBadge, { backgroundColor: isActive ? '#ff525222' : '#00e67622' }]}>
                    <Text style={[styles.statusText, { color: isActive ? '#ff5252' : '#00e676' }]}>
                      {item.status.toUpperCase()}
                    </Text>
                  </View>
                </View>

                <Text style={styles.cardDoor}>Door: {item.doorId}</Text>
                <Text style={styles.cardReason}>{item.reason}</Text>
                <Text style={styles.cardTime}>
                  {formatDateTime(item.createdAt)} · {item.attempts} attempt{item.attempts !== 1 ? 's' : ''}
                </Text>

                {item.acknowledgedBy && (
                  <Text style={styles.cardAckBy}>Acknowledged by UID: {item.acknowledgedBy}</Text>
                )}

                {/* Acknowledge button – admin only, shown on active alarms */}
                {isActive && (
                  <TouchableOpacity
                    style={styles.ackBtn}
                    onPress={() => acknowledge(item.id!)}
                    disabled={acking === item.id}
                  >
                    {acking === item.id
                      ? <ActivityIndicator color="#0a0a0a" size="small" />
                      : <Text style={styles.ackBtnText}>Mark as Acknowledged</Text>
                    }
                  </TouchableOpacity>
                )}
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: '#0a0a0a', padding: 16 },
  centered:    { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0a0a0a' },
  title:       { fontSize: 22, fontWeight: '700', color: '#fff', marginBottom: 4 },
  subtitle:    { fontSize: 12, color: '#555', marginBottom: 16 },
  emptyWrap:   { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyIcon:   { fontSize: 48, marginBottom: 12 },
  emptyText:   { color: '#444', fontSize: 14 },
  card: {
    borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1,
  },
  cardActive:  { backgroundColor: '#1a0808', borderColor: '#ff525255' },
  cardAcked:   { backgroundColor: '#161616', borderColor: '#222' },
  cardHeader:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  cardType:    { fontSize: 14, fontWeight: '700' },
  statusBadge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  statusText:  { fontSize: 10, fontWeight: '700' },
  cardDoor:    { color: '#888', fontSize: 12, marginBottom: 4 },
  cardReason:  { color: '#ccc', fontSize: 13, marginBottom: 6 },
  cardTime:    { color: '#555', fontSize: 11, marginBottom: 4 },
  cardAckBy:   { color: '#555', fontSize: 11, fontStyle: 'italic' },
  ackBtn: {
    marginTop: 10, backgroundColor: '#00e676', borderRadius: 8,
    paddingVertical: 10, alignItems: 'center',
  },
  ackBtnText:  { color: '#0a0a0a', fontWeight: '700', fontSize: 13 },
});
