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
  where,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import type { DoorEvent } from '../types';

const typeColor = (t: string) =>
  t === 'RFID_GRANTED' ? '#00e676' : t === 'RFID_DENIED' ? '#ff5252' : '#ffb300';

const typeIcon = (t: string) =>
  t === 'RFID_GRANTED' ? '✅' : t === 'RFID_DENIED' ? '❌' : '🔔';

export default function RFIDLogsScreen() {
  const [events,  setEvents]  = useState<DoorEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const q = query(
      collection(db, 'events'),
      where('doorId', '==', 'rfid_door'),
      orderBy('createdAt', 'desc'),
      limit(50),
    );

    const unsub = onSnapshot(q, (snap) => {
      setEvents(snap.docs.map((d) => ({ id: d.id, ...d.data() } as DoorEvent)));
      setLoading(false);
    });

    return unsub;
  }, []);

  const formatDateTime = (ts: any): string => {
    if (!ts) return '—';
    const d = ts.toDate?.() ?? new Date(ts);
    return d.toLocaleString([], {
      month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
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
      <Text style={styles.title}>RFID Logs</Text>
      <Text style={styles.subtitle}>Door 1 – RFID reader events (live)</Text>

      {events.length === 0 ? (
        <View style={styles.emptyWrap}>
          <Text style={styles.emptyIcon}>📋</Text>
          <Text style={styles.emptyText}>No RFID events recorded yet.</Text>
        </View>
      ) : (
        <FlatList
          data={events}
          keyExtractor={(item) => item.id!}
          contentContainerStyle={{ paddingBottom: 40 }}
          renderItem={({ item }) => (
            <View style={[styles.row, { borderLeftColor: typeColor(item.type) }]}>
              <Text style={styles.rowIcon}>{typeIcon(item.type)}</Text>
              <View style={{ flex: 1 }}>
                <View style={styles.rowTop}>
                  <Text style={[styles.rowType, { color: typeColor(item.type) }]}>
                    {item.type}
                  </Text>
                  <Text style={styles.rowTime}>{formatDateTime(item.createdAt)}</Text>
                </View>
                {item.uidOrQr ? (
                  <Text style={styles.rowUid}>UID: {item.uidOrQr}</Text>
                ) : null}
                <Text style={styles.rowMsg} numberOfLines={2}>{item.message}</Text>
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container:  { flex: 1, backgroundColor: '#0a0a0a', padding: 16 },
  centered:   { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0a0a0a' },
  title:      { fontSize: 22, fontWeight: '700', color: '#fff', marginBottom: 4 },
  subtitle:   { fontSize: 12, color: '#555', marginBottom: 16 },
  emptyWrap:  { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyIcon:  { fontSize: 48, marginBottom: 12 },
  emptyText:  { color: '#444', fontSize: 14 },
  row: {
    backgroundColor: '#161616', borderRadius: 10, padding: 12,
    marginBottom: 8, flexDirection: 'row', alignItems: 'flex-start',
    borderLeftWidth: 3, borderWidth: 1, borderColor: '#1e1e1e',
  },
  rowIcon:    { fontSize: 20, marginRight: 10, marginTop: 1 },
  rowTop:     { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowType:    { fontSize: 13, fontWeight: '700' },
  rowTime:    { fontSize: 11, color: '#444' },
  rowUid:     { fontSize: 11, color: '#888', marginTop: 2, fontFamily: 'monospace' },
  rowMsg:     { fontSize: 12, color: '#666', marginTop: 3 },
});
