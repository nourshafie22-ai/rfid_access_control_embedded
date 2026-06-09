const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Force the browser bundle for Firebase Auth — the React Native bundle tries
// to import AsyncStorage via TurboModules at init time and fails in Expo Go.
// The browser bundle falls back to in-memory persistence (no localStorage in RN)
// which is fine for a demo.
config.resolver.unstable_enablePackageExports = false;

module.exports = config;