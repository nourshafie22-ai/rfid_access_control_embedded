import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import {
  collection,
  query,
  orderBy,
  limit,
  onSnapshot,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import type { DoorEvent } from '../types';

// Colour + icon per event type
const EVENT_META: Record<string, { color: string; icon: string }> = {
  RFID_GRANTED:  { color: '#00e676', icon: '✅' },
  RFID_DENIED:   { color: '#ff5252', icon: '❌' },
  QR_GRANTED:    { color: '#00e676', icon: '✅' },
  QR_DENIED:     { color: '#ff5252', icon: '❌' },
  DOOR_OPENED:   { color: '#40c4ff', icon: '🚪' },
};

function formatDateTime(ts: any): string {
  if (!ts) return '—';
  const d: Date = ts.toDate?.() ?? new Date(ts);
  return d.toLocaleString([], {
    month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

export default function EventsScreen() {
  const [events,  setEvents]  = useState<DoorEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(
      collection(db, 'events'),
      orderBy('createdAt', 'desc'),
      limit(100),
    );

    const unsub = onSnapshot(q, (snap) => {
      setEvents(snap.docs.map((d) => ({ id: d.id, ...d.data() } as DoorEvent)));
      setLoading(false);
    });

    return unsub;
  }, []);

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color="#00e676" size="large" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Event Log</Text>
      <Text style={styles.subtitle}>Last 100 access events (RFID + QR)</Text>

      {events.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyIcon}>📋</Text>
          <Text style={styles.emptyText}>No events yet. Waiting for door activity.</Text>
        </View>
      ) : (
        <FlatList
          data={events}
          keyExtractor={(item) => item.id!}
          contentContainerStyle={{ paddingBottom: 40 }}
          renderItem={({ item }) => {
            const meta = EVENT_META[item.type] ?? { color: '#888', icon: '•' };
            return (
              <View style={styles.row}>
                {/* Left colour bar */}
                <View style={[styles.bar, { backgroundColor: meta.color }]} />

                <View style={styles.rowContent}>
                  <View style={styles.rowHeader}>
                    <Text style={[styles.rowType, { color: meta.color }]}>
                      {meta.icon} {item.type.replace(/_/g, ' ')}
                    </Text>
                    <Text style={styles.rowDoor}>
                      {item.doorId === 'rfid_door' ? 'RFID Door' : 'QR Door'}
                    </Text>
                  </View>
                  <Text style={styles.rowMessage}>{item.message}</Text>
                  {!!item.uidOrQr && (
                    <Text style={styles.rowUid} numberOfLines={1}>
                      {item.uidOrQr}
                    </Text>
                  )}
                  <Text style={styles.rowTime}>{formatDateTime(item.createdAt)}</Text>
                </View>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0a0a', padding: 16 },
  centered:  { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0a0a0a' },
  title:     { fontSize: 22, fontWeight: '700', color: '#fff', marginBottom: 4 },
  subtitle:  { fontSize: 12, color: '#555', marginBottom: 16 },

  emptyWrap: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyText: { color: '#444', fontSize: 14 },

  row: {
    flexDirection: 'row',
    backgroundColor: '#161616',
    borderRadius: 10,
    marginBottom: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#1e1e1e',
  },
  bar:          { width: 4 },
  rowContent:   { flex: 1, padding: 12 },
  rowHeader:    { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  rowType:      { fontSize: 13, fontWeight: '700' },
  rowDoor:      { fontSize: 11, color: '#555' },
  rowMessage:   { color: '#ccc', fontSize: 13, marginBottom: 3 },
  rowUid:       { color: '#555', fontSize: 11, fontFamily: 'monospace', marginBottom: 2 },
  rowTime:      { color: '#444', fontSize: 11 },
});
