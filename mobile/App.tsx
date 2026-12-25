import { CartScreen } from './src/screens/CartScreen';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AddProductScreen } from './src/screens/AddProductScreen';
import { AuthScreen } from './src/screens/AuthScreen';
import { PantryScreen } from './src/screens/PantryScreen';
import { RecipesScreen } from './src/screens/RecipesScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { api, getAuthToken } from './src/services/api';
import { configureNotificationsAsync } from './src/services/notifications';
import { Product, User } from './src/types';

type TabKey = 'pantry' | 'add' | 'recipes' | 'settings' | 'cart';

async function scanNotificationsSilently() {
  try {
    await api.checkExpiringNow();
  } catch (error) {
    console.warn('Otomatik bildirim taraması başarısız.', error);
  }
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('pantry');
  const [refreshKey, setRefreshKey] = useState(0);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [recipeFocus, setRecipeFocus] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    async function restoreSession() {
      try {
        const token = await getAuthToken();
        if (token) {
          const res = await api.getMe();
          setUser(res.user);
        }
      } catch {
        await api.logout();
      } finally {
        setBooting(false);
      }
    }
    restoreSession();
  }, []);

  useEffect(() => {
    if (user?.id) void scanNotificationsSilently();
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    configureNotificationsAsync().then(async ({ granted, pushToken }) => {
      if (granted && pushToken && pushToken !== user.pushToken) {
        try {
          const res = await api.updateSettings({ pushToken });
          setUser(res.user);
        } catch {
          // Ignore sync failure
        }
      }
    });

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const screen = response.notification.request.content.data?.screen;
      if (screen === 'Recipes') {
        setActiveTab('recipes');
      }
    });

    return () => sub.remove();
  }, [user]);

  if (booting) {
    return (
      <SafeAreaProvider>
        <View style={styles.bootCenter}>
          <ActivityIndicator size="large" color="#059669" />
          <Text style={styles.bootText}>SKT Takip Yükleniyor...</Text>
        </View>
      </SafeAreaProvider>
    );
  }

  if (!user) {
    return (
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1, backgroundColor: '#ECFDF5' }}>
          <StatusBar style="dark" />
          <AuthScreen onAuthenticated={(loggedInUser) => setUser(loggedInUser)} />
        </SafeAreaView>
      </SafeAreaProvider>
    );
  }

  const headerTitles: Record<TabKey, string> = {
    pantry: 'Dolabım & SKT Takibi',
    add: editingProduct ? 'Ürünü Düzenle' : 'Ürün Ekle / Tara',
    recipes: 'Yemek Tarifi Önerileri',
    cart: 'Sepet',
    settings: 'Bildirimler & Ayarlar',
  };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <StatusBar style="dark" />
        <View style={styles.header}>
          <Text style={styles.headerTitle}>{headerTitles[activeTab]}</Text>
          <View style={styles.headerPill}>
            <Ionicons name="notifications" size={14} color="#059669" />
            <Text style={styles.headerPillText}>{user.alertDaysBefore} gün kala uyarı</Text>
          </View>
        </View>

        <View style={styles.body}>
          {activeTab === 'pantry' && (
            <PantryScreen
              refreshKey={refreshKey}
              onAddProduct={() => {
                setEditingProduct(null);
                setActiveTab('add');
              }}
              onEditProduct={(prod) => {
                setEditingProduct(prod);
                setActiveTab('add');
              }}
              onSuggestRecipesForProduct={(prod) => {
                setRecipeFocus({ id: prod.id, name: prod.name });
                setActiveTab('recipes');
              }}
            />
          )}

          {activeTab === 'add' && (
            <AddProductScreen
              editingProduct={editingProduct}
              alertDaysBefore={user.alertDaysBefore}
              onSaved={() => {
                if (!editingProduct) void scanNotificationsSilently();
                setEditingProduct(null);
                setRefreshKey((k) => k + 1);
                setActiveTab('pantry');
              }}
              onCancelEdit={() => {
                setEditingProduct(null);
                setActiveTab('pantry');
              }}
            />
          )}

          {activeTab === 'recipes' && (
            <RecipesScreen
              refreshKey={refreshKey}
              focusProductId={recipeFocus?.id}
              focusProductName={recipeFocus?.name}
              onClearFocus={() => setRecipeFocus(null)}
            />
          )}

          {activeTab === 'cart' && <CartScreen />}

          {activeTab === 'settings' && (
            <SettingsScreen
              user={user}
              onUserUpdated={(updated) => setUser(updated)}
              onLogout={async () => {
                await api.logout();
                setUser(null);
              }}
            />
          )}
        </View>

        <View style={styles.tabBar}>
          {[
            { key: 'pantry', label: 'Dolabım', icon: 'basket' },
            { key: 'add', label: 'Ürün Ekle', icon: 'camera' },
            { key: 'recipes', label: 'Tarifler', icon: 'restaurant' },
            { key: 'settings', label: 'Bildirim', icon: 'notifications' },
            { key: 'cart', label: 'Sepet', icon: 'cart' },
          ].map((tab) => {
            const active = activeTab === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                style={styles.tabItem}
                onPress={() => {
                  if (tab.key !== 'add') setEditingProduct(null);
                  setActiveTab(tab.key as TabKey);
                }}
              >
                <Ionicons
                  name={(active ? tab.icon : `${tab.icon}-outline`) as keyof typeof Ionicons.glyphMap}
                  size={22}
                  color={active ? '#059669' : '#6B7280'}
                />
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  bootCenter: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#ECFDF5' },
  bootText: { marginTop: 12, color: '#065F46', fontWeight: '600' },
  safeArea: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexWrap: 'wrap',
    gap: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 16,
    paddingRight: Constants.executionEnvironment === ExecutionEnvironment.StoreClient ? 72 : 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  headerTitle: { flexShrink: 1, fontSize: 18, fontWeight: '800', color: '#111827' },
  headerPill: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  headerPillText: { flexShrink: 1, fontSize: 11, fontWeight: '700', color: '#047857' },
  body: { flex: 1, backgroundColor: '#F9FAFB' },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingVertical: 8,
  },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 },
  tabLabel: { fontSize: 11, fontWeight: '600', color: '#6B7280' },
  tabLabelActive: { color: '#059669', fontWeight: '800' },
});
