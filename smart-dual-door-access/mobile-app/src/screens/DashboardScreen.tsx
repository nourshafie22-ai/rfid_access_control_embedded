import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import {
  collection,
  query,
  orderBy,
  limit,
  onSnapshot,
  where,
  Timestamp,
} from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import { auth, db } from '../services/firebase';
import type { DoorEvent, Alarm, Door } from '../types';

// ── Helpers ───────────────────────────────────────────────────────────────
const todayStart = (): Timestamp => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return Timestamp.fromDate(d);
};

const doorStatusColor = (s: string) =>
  s === 'open' ? '#00e676' : s === 'alarm' ? '#ff5252' : s === 'offline' ? '#888' : '#ffb300';

const eventTypeColor = (t: string) =>
  t.includes('GRANTED') ? '#00e676' : t.includes('DENIED') ? '#ff5252' : '#ffb300';

// ── Component ─────────────────────────────────────────────────────────────
export default function DashboardScreen() {
  const [doors,       setDoors]       = useState<Door[]>([]);
  const [events,      setEvents]      = useState<DoorEvent[]>([]);
  const [alarms,      setAlarms]      = useState<Alarm[]>([]);
  const [todayCount,  setTodayCount]  = useState(0);
  const [refreshing,  setRefreshing]  = useState(false);

  // Realtime door statuses
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'doors'), (snap) => {
      setDoors(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Door)));
    });
    return unsub;
  }, []);

  // Latest 10 events (realtime)
  useEffect(() => {
    const q = query(collection(db, 'events'), orderBy('createdAt', 'desc'), limit(10));
    const unsub = onSnapshot(q, (snap) => {
      setEvents(snap.docs.map((d) => ({ id: d.id, ...d.data() } as DoorEvent)));
    });
    return unsub;
  }, []);

  // Active alarms (realtime)
  useEffect(() => {
    const q = query(collection(db, 'alarms'), where('status', '==', 'active'));
    const unsub = onSnapshot(q, (snap) => {
      setAlarms(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Alarm)));
    });
    return unsub;
  }, []);

  // Today's total events count (realtime)
  useEffect(() => {
    const q = query(collection(db, 'events'), where('createdAt', '>=', todayStart()));
    const unsub = onSnapshot(q, (snap) => {
      setTodayCount(snap.size);
    });
    return unsub;
  }, []);

  const formatTime = (ts: Timestamp | undefined): string => {
    if (!ts) return '—';
    return ts.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const handleLogout = () => signOut(auth);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} tintColor="#00e676" />}
    >
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Dashboard</Text>
        <TouchableOpacity onPress={handleLogout}>
          <Text style={styles.logoutBtn}>Sign out</Text>
        </TouchableOpacity>
      </View>

      {/* Stats row */}
      <View style={styles.statsRow}>
        <View style={[styles.statCard, { flex: 1 }]}>
          <Text style={styles.statNumber}>{todayCount}</Text>
          <Text style={styles.statLabel}>Events today</Text>
        </View>
        <View style={[styles.statCard, { flex: 1, marginLeft: 10 }]}>
          <Text style={[styles.statNumber, { color: '#ff5252' }]}>{alarms.length}</Text>
          <Text style={styles.statLabel}>Active alarms</Text>
        </View>
      </View>

      {/* Door statuses */}
      <Text style={styles.sectionTitle}>Door Status</Text>
      {doors.length === 0 && (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>No door data yet. Hardware not connected.</Text>
        </View>
      )}
      {doors.map((door) => (
        <View key={door.id} style={styles.doorCard}>
          <View>
            <Text style={styles.doorName}>{door.name || door.id}</Text>
            <Text style={styles.doorSeen}>Last seen: {formatTime(door.lastSeen)}</Text>
          </View>
          <View style={[styles.badge, { backgroundColor: doorStatusColor(door.status) + '22' }]}>
            <Text style={[styles.badgeText, { color: doorStatusColor(door.status) }]}>
              {door.status.toUpperCase()}
            </Text>
          </View>
        </View>
      ))}

      {/* Active alarms */}
      {alarms.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>Active Alarms</Text>
          {alarms.map((alarm) => (
            <View key={alarm.id} style={styles.alarmCard}>
              <Text style={styles.alarmTitle}>🚨 {alarm.type} – {alarm.doorId}</Text>
              <Text style={styles.alarmReason}>{alarm.reason}</Text>
              <Text style={styles.alarmTime}>{formatTime(alarm.createdAt)}</Text>
            </View>
          ))}
        </>
      )}

      {/* Latest events */}
      <Text style={styles.sectionTitle}>Latest Access Logs</Text>
      {events.length === 0 && (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>No events recorded yet.</Text>
        </View>
      )}
      {events.map((ev) => (
        <View key={ev.id} style={styles.eventRow}>
          <View style={[styles.eventDot, { backgroundColor: eventTypeColor(ev.type) }]} />
          <View style={{ flex: 1 }}>
            <Text style={styles.eventType}>{ev.type}</Text>
            <Text style={styles.eventMsg} numberOfLines={1}>{ev.message}</Text>
          </View>
          <Text style={styles.eventTime}>{formatTime(ev.createdAt)}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: '#0a0a0a' },
  content:      { padding: 16, paddingBottom: 40 },
  header:       { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  headerTitle:  { fontSize: 22, fontWeight: '700', color: '#fff' },
  logoutBtn:    { color: '#ff5252', fontSize: 14 },
  statsRow:     { flexDirection: 'row', marginBottom: 20 },
  statCard:     { backgroundColor: '#161616', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#222' },
  statNumber:   { fontSize: 32, fontWeight: '800', color: '#00e676' },
  statLabel:    { fontSize: 12, color: '#666', marginTop: 4 },
  sectionTitle: { fontSize: 13, fontWeight: '600', color: '#555', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10, marginTop: 20 },
  doorCard: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: '#161616', borderRadius: 12, padding: 14,
    marginBottom: 8, borderWidth: 1, borderColor: '#222',
  },
  doorName:     { color: '#fff', fontSize: 15, fontWeight: '600' },
  doorSeen:     { color: '#555', fontSize: 11, marginTop: 3 },
  badge:        { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText:    { fontSize: 11, fontWeight: '700' },
  alarmCard: {
    backgroundColor: '#1a0a0a', borderRadius: 12, padding: 14,
    marginBottom: 8, borderWidth: 1, borderColor: '#ff525244',
  },
  alarmTitle:   { color: '#ff5252', fontWeight: '700', fontSize: 14 },
  alarmReason:  { color: '#ccc', fontSize: 12, marginTop: 4 },
  alarmTime:    { color: '#555', fontSize: 11, marginTop: 4 },
  eventRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#161616', borderRadius: 10, padding: 12,
    marginBottom: 6, borderWidth: 1, borderColor: '#1e1e1e',
  },
  eventDot:     { width: 8, height: 8, borderRadius: 4, marginRight: 10 },
  eventType:    { color: '#fff', fontSize: 13, fontWeight: '600' },
  eventMsg:     { color: '#666', fontSize: 11, marginTop: 2 },
  eventTime:    { color: '#444', fontSize: 11, marginLeft: 8 },
  emptyCard:    { backgroundColor: '#161616', borderRadius: 10, padding: 16, borderWidth: 1, borderColor: '#222' },
  emptyText:    { color: '#444', textAlign: 'center', fontSize: 13 },
});
