import { useRapidTaps } from '../utils/useRapidTaps';
import { ConnectionTest } from './ConnectionTest';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { api, getApiBaseUrl, setApiBaseUrl } from '../services/api';
import { User } from '../types';

interface Props {
  onAuthenticated: (user: User) => void;
}

export function AuthScreen({ onAuthenticated }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [serverUrl, setServerUrl] = useState('');
  const [addressEdited, setAddressEdited] = useState(false);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [loading, setLoading] = useState(false);

  const onLogoPress = useRapidTaps(5, () => setShowServerConfig(visible => !visible));

  useEffect(() => {
    getApiBaseUrl().then(setServerUrl);
  }, []);

  const handleSubmit = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Eksik Bilgi', 'Lütfen e-posta ve şifrenizi girin.');
      return;
    }
    if (mode === 'register' && name.trim().length < 2) {
      Alert.alert('Eksik Bilgi', 'Lütfen adınızı girin.');
      return;
    }

    setLoading(true);
    try {
      if (addressEdited && serverUrl.trim()) {
        setServerUrl(await setApiBaseUrl(serverUrl));
      }
      const res =
        mode === 'login'
          ? await api.login(email.trim(), password)
          : await api.register(name.trim(), email.trim(), password);
      onAuthenticated(res.user);
    } catch (err) {
      Alert.alert('Bağlantı / Giriş Hatası', (err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.logoBox}>
          <TouchableOpacity style={styles.iconCircle} onPress={onLogoPress} accessibilityLabel="SKT Takip">
            <Ionicons name="leaf" size={40} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.title}>SKT Takip</Text>
          <Text style={styles.subtitle}>
            Ürünlerini fotoğrafla veya barkodla kaydet, son 2 gün kala uyarı al ve yaklaşan
            ürünlerle yemek tarifi önerileri gör.
          </Text>
        </View>

        <View style={styles.card}>
          <View style={styles.tabRow}>
            <TouchableOpacity
              style={[styles.tabBtn, mode === 'login' && styles.tabBtnActive]}
              onPress={() => setMode('login')}
            >
              <Text style={[styles.tabText, mode === 'login' && styles.tabTextActive]}>
                Giriş Yap
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tabBtn, mode === 'register' && styles.tabBtnActive]}
              onPress={() => setMode('register')}
            >
              <Text style={[styles.tabText, mode === 'register' && styles.tabTextActive]}>
                Kayıt Ol
              </Text>
            </TouchableOpacity>
          </View>

          {mode === 'register' && (
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Ad Soyad</Text>
              <TextInput
                style={styles.input}
                placeholder="Örn. Ahmet Yılmaz"
                value={name}
                onChangeText={setName}
              />
            </View>
          )}

          <View style={styles.inputGroup}>
            <Text style={styles.label}>E-posta</Text>
            <TextInput
              style={styles.input}
              placeholder="ornek@mail.com"
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
          </View>

          <View style={styles.inputGroup}>
            <Text style={styles.label}>Şifre</Text>
            <TextInput
              style={styles.input}
              placeholder="En az 6 karakter"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />
          </View>

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={handleSubmit}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnText}>
                {mode === 'login' ? 'Giriş Yap' : 'Hesap Oluştur'}
              </Text>
            )}
          </TouchableOpacity>

          {showServerConfig && (
            <View style={styles.serverBox}>
              <Text style={styles.helperText}>
                Gerçek telefonda test için bilgisayarınızın yerel IP adresini veya canlı API URL’sini
                girin (örn. http://192.168.1.42:4000).
              </Text>
              <TextInput
                style={styles.input}
                value={serverUrl}
                onChangeText={value => { setAddressEdited(true); setServerUrl(value); }}
                autoCapitalize="none"
                placeholder="http://192.168.1.42:4000"
              />
              <ConnectionTest url={serverUrl} onClean={setServerUrl} />
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#ECFDF5' },
  scrollContent: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  logoBox: { alignItems: 'center', marginBottom: 24 },
  iconCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    elevation: 4,
  },
  title: { fontSize: 28, fontWeight: '800', color: '#064E3B' },
  subtitle: {
    fontSize: 14,
    color: '#047857',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 20,
    paddingHorizontal: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    padding: 4,
    marginBottom: 18,
  },
  tabBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  tabBtnActive: { backgroundColor: '#FFFFFF', elevation: 2 },
  tabText: { fontWeight: '600', color: '#6B7280' },
  tabTextActive: { color: '#059669' },
  inputGroup: { marginBottom: 14 },
  label: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    backgroundColor: '#F9FAFB',
    color: '#111827',
  },
  primaryBtn: {
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 6,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  serverBox: { marginTop: 12, gap: 8 },
  helperText: { fontSize: 12, color: '#6B7280', lineHeight: 17 },
});
