import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useRapidTaps } from '../utils/useRapidTaps';
import { ConnectionTest } from './ConnectionTest';
import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { api, getApiBaseUrl, setApiBaseUrl } from '../services/api';
import { triggerTestNotification } from '../services/notifications';
import { NotificationItem, User } from '../types';

const DEV_MODE_KEY = 'skt_dev_mode';

interface Props {
  user: User;
  onUserUpdated: (user: User) => void;
  onLogout: () => void;
}

export function SettingsScreen({ user, onUserUpdated, onLogout }: Props) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [serverUrl, setServerUrl] = useState('');
  const [checking, setChecking] = useState(false);

  const [devMode, setDevMode] = useState(false);
  const [modeMessage, setModeMessage] = useState('');

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(DEV_MODE_KEY)
      .then(value => { if (active) setDevMode(value === 'true'); })
      .catch(() => console.warn('Geliştirici modu okunamadı.'));
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!modeMessage) return;
    const timer = setTimeout(() => setModeMessage(''), 2200);
    return () => clearTimeout(timer);
  }, [modeMessage]);

  const onVersionPress = useRapidTaps(7, async () => {
    const next = !devMode;
    try {
      await AsyncStorage.setItem(DEV_MODE_KEY, String(next));
      setDevMode(next);
      setModeMessage(next ? 'Geliştirici modu açıldı' : 'Geliştirici modu kapatıldı');
    } catch {
      setModeMessage('Ayar kaydedilemedi.');
    }
  });

  const loadNotifications = useCallback(async () => {
    try {
      const res = await api.getNotifications();
      setNotifications(res.notifications);
    } catch {
      // Ignore silent load error
    }
  }, []);

  useEffect(() => {
    loadNotifications();
    getApiBaseUrl().then(setServerUrl);
  }, [loadNotifications]);

  const handleUpdateAlertDays = async (days: number) => {
    try {
      const res = await api.updateSettings({ alertDaysBefore: days });
      onUserUpdated(res.user);
      Alert.alert('Güncellendi', `SKT bildirim eşiği ${days} gün kala olarak ayarlandı.`);
    } catch (err) {
      Alert.alert('Hata', (err as Error).message);
    }
  };

  const handleCheckExpiringNow = async () => {
    setChecking(true);
    try {
      const res = await api.checkExpiringNow();
      await loadNotifications();
      Alert.alert(
        'Kontrol Tamamlandı',
        `${res.notificationsCreated} yeni uyarı kaydı oluşturuldu.`
      );
    } catch (err) {
      Alert.alert('Hata', (err as Error).message);
    } finally {
      setChecking(false);
    }
  };

  const handleSaveServerUrl = async () => {
    if (!serverUrl.trim()) return;
    setServerUrl(await setApiBaseUrl(serverUrl));
    Alert.alert('Kaydedildi', 'Sunucu adresi güncellendi.');
  };

  return (
    <View style={styles.container}>
      {modeMessage ? (
        <Text accessibilityLiveRegion="polite" style={styles.modeMessage}>{modeMessage}</Text>
      ) : null}
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Ionicons name="person" size={26} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.userName}>{user.name}</Text>
            <Text style={styles.userEmail}>{user.email}</Text>
          </View>
          <TouchableOpacity style={styles.logoutBtn} onPress={onLogout}>
            <Ionicons name="log-out-outline" size={18} color="#DC2626" />
            <Text style={styles.logoutText}>Çıkış</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Bildirim Zamanlaması</Text>
          <Text style={styles.cardSub}>
            Son kullanma tarihine kaç gün kala bildirim gönderilsin? (Varsayılan: 2 gün)
          </Text>
          <View style={styles.daysRow}>
            {[1, 2, 3, 5].map((d) => (
              <TouchableOpacity
                key={d}
                style={[
                  styles.dayChip,
                  user.alertDaysBefore === d && styles.dayChipActive,
                ]}
                onPress={() => handleUpdateAlertDays(d)}
              >
                <Text
                  style={[
                    styles.dayChipText,
                    user.alertDaysBefore === d && styles.dayChipTextActive,
                  ]}
                >
                  {d} Gün Kala
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Bildirim Geçmişi</Text>
          {notifications.length === 0 ? (
            <Text style={styles.emptyText}>Henüz bildirim kaydı bulunmuyor.</Text>
          ) : (
            notifications.map((n) => (
              <View key={n.id} style={styles.notifItem}>
                <Text style={styles.notifTitle}>{n.title}</Text>
                <Text style={styles.notifBody}>{n.body}</Text>
                <Text style={styles.notifDate}>
                  {new Date(n.sentAt).toLocaleString('tr-TR')}
                </Text>
              </View>
            ))
          )}
        </View>

        {devMode && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Geliştirici Araçları</Text>
            <View style={styles.btnRow}>
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={handleCheckExpiringNow}
                disabled={checking}
              >
                <Ionicons name="notifications-outline" size={16} color="#059669" />
                <Text style={styles.secondaryBtnText}>
                  {checking ? 'Kontrol ediliyor...' : 'DB Bildirimlerini Tara'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={async () => {
                  await triggerTestNotification();
                  Alert.alert('Test Gönderildi', '2 saniye içinde örnek telefon bildirimi gelecek.');
                }}
              >
                <Ionicons name="flash-outline" size={16} color="#059669" />
                <Text style={styles.secondaryBtnText}>Test Bildirimi</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.cardTitle}>Backend API Adresi</Text>
            <TextInput
              style={styles.input}
              value={serverUrl}
              onChangeText={setServerUrl}
              autoCapitalize="none"
              placeholder="http://192.168.1.42:4000"
            />
            <ConnectionTest url={serverUrl} onClean={setServerUrl} />
            <TouchableOpacity style={styles.saveUrlBtn} onPress={handleSaveServerUrl}>
              <Text style={styles.saveUrlText}>API Adresini Güncelle</Text>
            </TouchableOpacity>
          </View>
        )}
        <TouchableOpacity onPress={onVersionPress} style={styles.version}>
          <Text style={styles.versionText}>SKT Takip v{Constants.expoConfig?.version ?? '1.0'}</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  content: { padding: 16, paddingBottom: 40 },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 12,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
  userName: { fontSize: 16, fontWeight: '800', color: '#111827' },
  userEmail: { fontSize: 12, color: '#6B7280' },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  logoutText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 12,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: '#111827' },
  cardSub: { fontSize: 12, color: '#6B7280', marginTop: 4, marginBottom: 10 },
  daysRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  dayChip: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  dayChipActive: { backgroundColor: '#059669' },
  dayChipText: { fontSize: 12, fontWeight: '700', color: '#374151' },
  dayChipTextActive: { color: '#FFFFFF' },
  modeMessage: { padding: 10, textAlign: 'center', color: '#065F46', backgroundColor: '#D1FAE5' },
  version: { alignItems: 'center', padding: 14 },
  versionText: { fontSize: 12, color: '#6B7280', textAlign: 'center' },
  btnRow: { gap: 8, marginBottom: 12 },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  secondaryBtnText: { fontSize: 12, fontWeight: '700', color: '#047857' },
  emptyText: { fontSize: 13, color: '#6B7280', marginTop: 8 },
  notifItem: {
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 10,
    marginTop: 10,
  },
  notifTitle: { fontSize: 13, fontWeight: '700', color: '#111827' },
  notifBody: { fontSize: 12, color: '#4B5563', marginTop: 2 },
  notifDate: { fontSize: 10, color: '#9CA3AF', marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 8,
    backgroundColor: '#F9FAFB',
    fontSize: 14,
  },
  saveUrlBtn: {
    backgroundColor: '#111827',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    marginTop: 10,
  },
  saveUrlText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
});
