import { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface AppSettings {
  backendUrl:  string;
  esp32CamIp:  string;
  adminEmail:  string;
}

const DEFAULTS: AppSettings = {
  backendUrl:  'http://192.168.1.50:8000',
  esp32CamIp:  'http://192.168.1.100',
  adminEmail:  'admin@yourdomain.com',
};

const KEY = '@smart_door_settings';

export function useSettings() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULTS);
  const [loaded,   setLoaded]   = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((raw) => {
      if (raw) {
        try { setSettings({ ...DEFAULTS, ...JSON.parse(raw) }); } catch {}
      }
      setLoaded(true);
    });
  }, []);

  const save = useCallback(async (updates: Partial<AppSettings>) => {
    const next = { ...settings, ...updates };
    setSettings(next);
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  }, [settings]);

  return { settings, save, loaded };
}
