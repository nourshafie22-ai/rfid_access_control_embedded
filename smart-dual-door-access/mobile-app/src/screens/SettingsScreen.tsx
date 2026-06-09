import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { signOut } from 'firebase/auth';
import { auth } from '../services/firebase';
import { useSettings } from '../hooks/useSettings';

export default function SettingsScreen() {
  const { settings, save, loaded } = useSettings();

  const [backendUrl, setBackendUrl] = useState('');
  const [esp32Ip,    setEsp32Ip]    = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [saving,     setSaving]     = useState(false);

  useEffect(() => {
    if (loaded) {
      setBackendUrl(settings.backendUrl);
      setEsp32Ip(settings.esp32CamIp);
      setAdminEmail(settings.adminEmail);
    }
  }, [loaded, settings]);

  const handleSave = async () => {
    if (!backendUrl.startsWith('http')) {
      Alert.alert('Invalid URL', 'Backend URL must start with http://');
      return;
    }
    setSaving(true);
    await save({
      backendUrl:  backendUrl.trim(),
      esp32CamIp:  esp32Ip.trim(),
      adminEmail:  adminEmail.trim(),
    });
    setSaving(false);
    Alert.alert('Saved', 'Settings updated successfully.');
  };

  const handleLogout = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: () => signOut(auth) },
    ]);
  };

  const testBackend = async () => {
    try {
      const resp = await fetch(`${backendUrl}/health`, { signal: AbortSignal.timeout(5000) });
      const data = await resp.json();
      Alert.alert('Backend OK', JSON.stringify(data, null, 2));
    } catch {
      Alert.alert('Backend unreachable', `Cannot reach ${backendUrl}`);
    }
  };

  const testESP32 = async () => {
    try {
      const resp = await fetch(`${esp32Ip}/health`, { signal: AbortSignal.timeout(5000) });
      const data = await resp.json();
      Alert.alert('ESP32-CAM OK', JSON.stringify(data, null, 2));
    } catch {
      Alert.alert('ESP32-CAM unreachable', `Cannot reach ${esp32Ip}`);
    }
  };

  if (!loaded) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color="#00e676" />
      </View>
    );
  }

  const user = auth.currentUser;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Settings</Text>

      {/* User info */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Signed in as</Text>
        <View style={styles.infoCard}>
          <Text style={styles.infoEmail}>{user?.email ?? '—'}</Text>
          <Text style={styles.infoUid}>UID: {user?.uid ?? '—'}</Text>
        </View>
      </View>

      {/* Network config */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Network</Text>

        <Text style={styles.label}>Backend URL</Text>
        <TextInput
          style={styles.input}
          value={backendUrl}
          onChangeText={setBackendUrl}
          placeholder="http://192.168.1.50:8000"
          placeholderTextColor="#333"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <TouchableOpacity style={styles.testBtn} onPress={testBackend}>
          <Text style={styles.testBtnText}>Test Backend</Text>
        </TouchableOpacity>

        <Text style={styles.label}>ESP32-CAM IP</Text>
        <TextInput
          style={styles.input}
          value={esp32Ip}
          onChangeText={setEsp32Ip}
          placeholder="http://192.168.1.100"
          placeholderTextColor="#333"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <TouchableOpacity style={styles.testBtn} onPress={testESP32}>
          <Text style={styles.testBtnText}>Test ESP32-CAM</Text>
        </TouchableOpacity>

        <Text style={styles.label}>Admin Email (for alerts)</Text>
        <TextInput
          style={styles.input}
          value={adminEmail}
          onChangeText={setAdminEmail}
          placeholder="admin@yourdomain.com"
          placeholderTextColor="#333"
          keyboardType="email-address"
          autoCapitalize="none"
        />
      </View>

      {/* Save */}
      <TouchableOpacity
        style={[styles.saveBtn, saving && styles.disabled]}
        onPress={handleSave}
        disabled={saving}
      >
        {saving
          ? <ActivityIndicator color="#0a0a0a" />
          : <Text style={styles.saveBtnText}>Save Settings</Text>
        }
      </TouchableOpacity>

      {/* Sign out */}
      <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
        <Text style={styles.logoutText}>Sign Out</Text>
      </TouchableOpacity>

      <Text style={styles.version}>Smart Dual Door Access Control v1.0</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: '#0a0a0a' },
  content:      { padding: 16, paddingBottom: 60 },
  centered:     { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0a0a0a' },
  title:        { fontSize: 22, fontWeight: '700', color: '#fff', marginBottom: 20 },
  section:      { marginBottom: 24 },
  sectionTitle: { fontSize: 11, fontWeight: '600', color: '#555', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 },
  infoCard:     { backgroundColor: '#161616', borderRadius: 10, padding: 14, borderWidth: 1, borderColor: '#222' },
  infoEmail:    { color: '#fff', fontSize: 15 },
  infoUid:      { color: '#555', fontSize: 11, marginTop: 4, fontFamily: 'monospace' },
  label:        { color: '#888', fontSize: 12, marginBottom: 6, marginTop: 14, textTransform: 'uppercase', letterSpacing: 0.8 },
  input: {
    backgroundColor: '#161616', borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 12,
    color: '#fff', fontSize: 14,
    borderWidth: 1, borderColor: '#2a2a2a',
  },
  testBtn:      { marginTop: 8, alignSelf: 'flex-start', paddingVertical: 6, paddingHorizontal: 14, backgroundColor: '#1a1a1a', borderRadius: 6, borderWidth: 1, borderColor: '#333' },
  testBtnText:  { color: '#00e676', fontSize: 12 },
  saveBtn:      { backgroundColor: '#00e676', borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 8 },
  disabled:     { opacity: 0.5 },
  saveBtnText:  { color: '#0a0a0a', fontSize: 16, fontWeight: '700' },
  logoutBtn:    { marginTop: 14, borderRadius: 12, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: '#ff525255' },
  logoutText:   { color: '#ff5252', fontSize: 15, fontWeight: '600' },
  version:      { textAlign: 'center', color: '#2a2a2a', fontSize: 11, marginTop: 24 },
});
