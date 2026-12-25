import { useBarcodeScanner } from './useBarcodeScanner';
import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { api } from '../services/api';
import { cancelScheduledNotification } from '../services/notifications';
import { PantrySummary, Product } from '../types';
import {
  formatRemainingBadge,
  getUrgencyColors,
  isoToDisplayDate,
} from '../utils/dateUtils';

interface Props {
  refreshKey: number;
  onAddProduct: () => void;
  onEditProduct: (product: Product) => void;
  onSuggestRecipesForProduct: (product: Product) => void;
}

export function PantryScreen({
  refreshKey,
  onAddProduct,
  onEditProduct,
  onSuggestRecipesForProduct,
}: Props) {
  const [products, setProducts] = useState<Product[]>([]);
  const [summary, setSummary] = useState<PantrySummary | null>(null);
  const [filter, setFilter] = useState<'all' | 'urgent' | 'expired'>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [prodRes, sumRes] = await Promise.all([
        api.getProducts({ status: 'ACTIVE', filter, search: search.trim() || undefined }),
        api.getSummary(),
      ]);
      setProducts(prodRes.products);
      setSummary(sumRes);
    } catch (err) {
      Alert.alert('Hata', (err as Error).message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter, search]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshKey]);

  const [message, setMessage] = useState('');
  const [pendingCode, setPendingCode] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const finishLock = useRef(false);

  async function runFinish(action: () => Promise<void>) {
    if (finishLock.current) return;
    finishLock.current = true;
    setFinishing(true);
    setMessage('');
    setPendingCode(null);
    try {
      await action();
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      finishLock.current = false;
      setFinishing(false);
    }
  }

  async function finish(product: Product) {
    const { item } = await api.finishProduct(product.id);
    setProducts(prev => prev.filter(p => p.id !== product.id));
    setMessage(item.name + ' sepete eklendi. Sepette ' + item.quantity + ' adet var.');
    await cancelScheduledNotification(product.localNotificationId);
    await loadData();
  }

  const { openBarcodeScanner, scanner } = useBarcodeScanner(code => runFinish(async () => {
    // The visible list may be filtered. The API orders active products by expiry.
    const active = await api.getProducts({ status: 'ACTIVE' });
    const product = active.products.find(p => p.barcode?.trim() === code);
    if (product) await finish(product);
    else setPendingCode(code);
  }), setMessage);

  function addUnknown(code: string) {
    return runFinish(async () => {
      const info = await api.lookupBarcode(code);
      const { item } = await api.addToCart({
        barcode: code,
        name: info.name?.trim() || 'Barkod ' + code,
        brand: info.brand,
      });
      setMessage(item.name + ' sepete eklendi. Sepette ' + item.quantity + ' adet var.');
    });
  }

  const handleDelete = (product: Product) => {
    Alert.alert(
      'Ürünü Sil',
      `${product.name} ürününü silmek istediğinize emin misiniz?`,
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: async () => {
            try {
              await cancelScheduledNotification(product.localNotificationId);
              await api.deleteProduct(product.id);
              loadData();
            } catch (err) {
              Alert.alert('Hata', (err as Error).message);
            }
          },
        },
      ]
    );
  };

  const renderProduct = ({ item }: { item: Product }) => {
    const colors = getUrgencyColors(item.urgency);
    return (
      <View style={[styles.card, { backgroundColor: colors.bg, borderColor: colors.border }]}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.productName}>{item.name}</Text>
            <Text style={styles.productMeta}>
              {item.brand ? `${item.brand} • ` : ''}
              {item.category} • {item.quantity} {item.unit}
            </Text>
          </View>
          <View style={[styles.badge, { backgroundColor: colors.badgeBg }]}>
            <Text style={[styles.badgeText, { color: colors.text }]}>
              {formatRemainingBadge(item.daysRemaining)}
            </Text>
          </View>
        </View>

        <View style={styles.cardInfoRow}>
          <Text style={styles.expiryText}>
            SKT: <Text style={styles.expiryBold}>{isoToDisplayDate(item.expiryDateIso)}</Text>
          </Text>
          <View style={styles.methodPill}>
            <Text style={styles.methodText}>{item.entryMethod}</Text>
          </View>
        </View>

        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={[styles.actionBtn, styles.consumeBtn]}
            disabled={finishing}
            onPress={() => runFinish(() => finish(item))}
          >
            <Ionicons name="checkmark-circle-outline" size={16} color="#047857" />
            <Text style={styles.consumeBtnText}>Bitirdim</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, styles.recipeBtn]}
            onPress={() => onSuggestRecipesForProduct(item)}
          >
            <Ionicons name="restaurant-outline" size={16} color="#B45309" />
            <Text style={styles.recipeBtnText}>Tarif Öner</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.iconBtn} onPress={() => onEditProduct(item)}>
            <Ionicons name="create-outline" size={18} color="#4B5563" />
          </TouchableOpacity>

          <TouchableOpacity style={styles.iconBtn} onPress={() => handleDelete(item)}>
            <Ionicons name="trash-outline" size={18} color="#DC2626" />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {summary && (
        <View style={styles.summaryRow}>
          <TouchableOpacity
            style={[styles.summaryCard, { backgroundColor: '#ECFDF5' }]}
            onPress={() => setFilter('all')}
          >
            <Text style={[styles.summaryNum, { color: '#059669' }]}>{summary.totalActive}</Text>
            <Text style={styles.summaryLabel}>Aktif Ürün</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.summaryCard, { backgroundColor: '#FEF3C7' }]}
            onPress={() => setFilter('urgent')}
          >
            <Text style={[styles.summaryNum, { color: '#B45309' }]}>
              {summary.expiringSoonCount}
            </Text>
            <Text style={styles.summaryLabel}>≤{summary.alertDaysBefore} Gün (Acil)</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.summaryCard, { backgroundColor: '#FEE2E2' }]}
            onPress={() => setFilter('expired')}
          >
            <Text style={[styles.summaryNum, { color: '#DC2626' }]}>{summary.expiredCount}</Text>
            <Text style={styles.summaryLabel}>SKT Geçmiş</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.searchRow}>
        <Ionicons name="search-outline" size={18} color="#9CA3AF" />
        <TextInput
          style={styles.searchInput}
          placeholder="Dolabında ürün ara (ör. süt, peynir)..."
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Ionicons name="close-circle" size={18} color="#9CA3AF" />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.filterRow}>
        {[
          { key: 'all', label: 'Tümü' },
          { key: 'urgent', label: 'Son 2 Gün (Acil)' },
          { key: 'expired', label: 'Tarihi Geçenler' },
        ].map((chip) => (
          <TouchableOpacity
            key={chip.key}
            style={[styles.filterChip, filter === chip.key && styles.filterChipActive]}
            onPress={() => setFilter(chip.key as 'all' | 'urgent' | 'expired')}
          >
            <Text
              style={[styles.filterChipText, filter === chip.key && styles.filterChipTextActive]}
            >
              {chip.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {scanner}
      <TouchableOpacity style={styles.scanFinish} disabled={finishing}
        onPress={() => { setPendingCode(null); void openBarcodeScanner(); }}>
        <Ionicons name="barcode-outline" size={20} color="#047857" />
        <Text style={styles.consumeBtnText}>Barkodla Bitir</Text>
      </TouchableOpacity>
      {pendingCode ? (
        <View style={styles.question}>
          <Text>Bu barkod dolabında yok, yine de sepete eklensin mi?</Text>
          <View style={styles.actionsRow}>
            <TouchableOpacity style={styles.actionBtn} onPress={() => setPendingCode(null)}>
              <Text>Hayır</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.actionBtn, styles.consumeBtn]} onPress={() => addUnknown(pendingCode)}>
              <Text style={styles.consumeBtnText}>Evet, ekle</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (message || finishing) ? (
        <Text style={styles.feedback} accessibilityLiveRegion="polite">{message || 'İşleniyor…'}</Text>
      ) : null}

      {loading ? (
        <ActivityIndicator size="large" color="#059669" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={products}
          keyExtractor={(item) => item.id}
          renderItem={renderProduct}
          contentContainerStyle={{ paddingBottom: 100 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadData();
              }}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="basket-outline" size={48} color="#9CA3AF" />
              <Text style={styles.emptyTitle}>Dolabınızda henüz ürün yok</Text>
              <Text style={styles.emptySub}>
                Alışveriş fişinizdeki ürünlerin fotoğrafını çekerek veya barkodunu okutarak hemen
                ekleyin.
              </Text>
              <TouchableOpacity style={styles.emptyBtn} onPress={onAddProduct}>
                <Text style={styles.emptyBtnText}>+ İlk Ürünü Ekle</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB', paddingHorizontal: 16, paddingTop: 12 },
  summaryRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  summaryCard: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  summaryNum: { fontSize: 22, fontWeight: '800' },
  summaryLabel: { fontSize: 12, color: '#374151', fontWeight: '600', marginTop: 2 },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
    marginBottom: 10,
  },
  searchInput: { flex: 1, fontSize: 14, color: '#111827' },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#E5E7EB',
  },
  filterChipActive: { backgroundColor: '#059669' },
  filterChipText: { fontSize: 12, fontWeight: '600', color: '#374151' },
  filterChipTextActive: { color: '#FFFFFF' },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 10,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  productName: { fontSize: 16, fontWeight: '700', color: '#111827' },
  productMeta: { fontSize: 12, color: '#6B7280', marginTop: 2 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  cardInfoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  expiryText: { fontSize: 13, color: '#4B5563' },
  expiryBold: { fontWeight: '700', color: '#111827' },
  methodPill: { backgroundColor: '#F3F4F6', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  methodText: { fontSize: 10, fontWeight: '700', color: '#6B7280' },
  scanFinish: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8,
    backgroundColor: '#ECFDF5', padding: 10, borderRadius: 12, marginBottom: 8,
  },
  question: { backgroundColor: '#FFFFFF', padding: 12, borderRadius: 12, marginBottom: 8 },
  feedback: { color: '#065F46', marginBottom: 10, fontSize: 13 },
  actionsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  consumeBtn: { backgroundColor: '#D1FAE5' },
  consumeBtnText: { fontSize: 12, fontWeight: '700', color: '#047857' },
  recipeBtn: { backgroundColor: '#FEF3C7' },
  recipeBtnText: { fontSize: 12, fontWeight: '700', color: '#B45309' },
  iconBtn: { padding: 6, marginLeft: 'auto' },
  emptyBox: { alignItems: 'center', marginTop: 50, paddingHorizontal: 24 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#374151', marginTop: 12 },
  emptySub: { fontSize: 13, color: '#6B7280', textAlign: 'center', marginTop: 6, lineHeight: 19 },
  emptyBtn: {
    marginTop: 16,
    backgroundColor: '#059669',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
  emptyBtnText: { color: '#FFFFFF', fontWeight: '700' },
});
