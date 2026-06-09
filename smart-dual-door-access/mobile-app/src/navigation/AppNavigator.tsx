/**
 * AppNavigator – React Navigation v7 + Expo SDK 54
 * Uses emoji text for tab icons (no icon library dependency).
 */

import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { NavigationContainer }        from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator }   from '@react-navigation/bottom-tabs';

import { useAuth }                           from '../context/AuthContext';
import { AuthStackParamList, MainTabParamList } from '../types';

import LoginScreen     from '../screens/LoginScreen';
import DashboardScreen from '../screens/DashboardScreen';
import QRScreen        from '../screens/QRScreen';
import EventsScreen    from '../screens/EventsScreen';
import AlarmsScreen    from '../screens/AlarmsScreen';
import SettingsScreen  from '../screens/SettingsScreen';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const MainTab   = createBottomTabNavigator<MainTabParamList>();

// Emoji icons for each tab
const TAB_ICONS: Record<keyof MainTabParamList, string> = {
  Dashboard: '🏠',
  QR:        '📱',
  Events:    '🔖',
  Alarms:    '🚨',
  Settings:  '⚙️',
};

// Human-readable tab labels
const TAB_LABELS: Record<keyof MainTabParamList, string> = {
  Dashboard: 'Dashboard',
  QR:        'QR Access',
  Events:    'Events',
  Alarms:    'Alarms',
  Settings:  'Settings',
};

function TabIcon({ name, color: _color, focused }: { name: keyof MainTabParamList; color: string; focused: boolean }) {
  return (
    <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.55 }}>
      {TAB_ICONS[name]}
    </Text>
  );
}

function MainTabs() {
  return (
    <MainTab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor:  '#111111',
          borderTopColor:   '#1e1e1e',
          borderTopWidth:   1,
          paddingBottom:    4,
          paddingTop:       4,
          height:           58,
        },
        tabBarActiveTintColor:   '#00e676',
        tabBarInactiveTintColor: '#444444',
        tabBarLabelStyle: { fontSize: 10, marginTop: 2 },
        tabBarLabel: TAB_LABELS[route.name as keyof MainTabParamList],
        tabBarIcon: ({ color, focused }) => (
          <TabIcon
            name={route.name as keyof MainTabParamList}
            color={color}
            focused={focused}
          />
        ),
      })}
    >
      <MainTab.Screen name="Dashboard" component={DashboardScreen} />
      <MainTab.Screen name="QR"        component={QRScreen}        />
      <MainTab.Screen name="Events"    component={EventsScreen}    />
      <MainTab.Screen name="Alarms"    component={AlarmsScreen}    />
      <MainTab.Screen name="Settings"  component={SettingsScreen}  />
    </MainTab.Navigator>
  );
}

export default function AppNavigator() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0a0a0a' }}>
        <ActivityIndicator color="#00e676" size="large" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      {user ? (
        <MainTabs />
      ) : (
        <AuthStack.Navigator screenOptions={{ headerShown: false }}>
          <AuthStack.Screen name="Login" component={LoginScreen} />
        </AuthStack.Navigator>
      )}
    </NavigationContainer>
  );
}
