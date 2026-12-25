import { currentPriceLocation, LocationPermissionError } from '../services/priceLocation';
import { ProductPrices } from './ProductPrices';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { api } from '../services/api';
import { CartItem, CartPrice } from '../types';

export function CartScreen() {
  const [items, setItems] = useState<CartItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);

  const [quotes, setQuotes] = useState<Record<string, CartPrice>>({});
  const [loadingPrice, setLoadingPrice] = useState('');
  const [serverLocation, setServerLocation] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [permissionDenied, setPermissionDenied] = useState(false);
  const lastArea = useRef('');
  const priceLock = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  async function loadPrices(ids: string[], selection?: string, refreshAll = false) {
    if (priceLock.current) return;
    priceLock.current = true;
    setLoadingPrice('locating');
    setLocationError('');
    setPermissionDenied(false);
    if (refreshAll) setQuotes({});
    try {
      const point = serverLocation ? undefined : await currentPriceLocation();
      if (!mounted.current) return;
      const selectedItem = selection ? ids[0] : undefined;
      const area = point ? JSON.stringify(point) : 'server';
      if (area !== lastArea.current && !refreshAll) {
        setQuotes({});
        ids = [...ids, ...items.map(item => item.id).filter(id => !ids.includes(id))];
      }
      lastArea.current = area;
      for (const id of ids) {
        if (!mounted.current) break;
        setLoadingPrice(id);
        let result: CartPrice;
        try {
          result = await api.getCartPrice(id, point, id === selectedItem ? selection : undefined);
          if (!result || (result.status === 'OK' && !result.offers?.length)) throw new Error();
        } catch (error) {
          const errorCode = error && typeof error === 'object' && 'errorCode' in error &&
            typeof error.errorCode === 'string' ? error.errorCode : 'API_ERROR';
          result = { itemId: id, errorCode, status: 'ERROR', matchedProduct: null, offers: [], fetchedAt: null };
        }
        if (mounted.current) setQuotes(prev => ({ ...prev, [id]: result }));
      }
    } catch (err) {
      if (mounted.current) {
        setQuotes({});
        setPermissionDenied(err instanceof LocationPermissionError);
        setLocationError(err instanceof Error ? err.message : 'Konum alınamadı.');
      }
    } finally {
      priceLock.current = false;
      if (mounted.current) setLoadingPrice('');
    }
  }

  async function refresh(change?: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      if (change) await change();
      const cart = await api.getCart();
      setItems(cart.items);
      setServerLocation(cart.serverLocation);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  useEffect(() => { void refresh(); }, []);
  const checked = items.filter(item => item.checked).length;

  const complete = items.length > 0 && !loadingPrice && items.every(item => ['OK', 'NOT_FOUND'].includes(quotes[item.id]?.status));
  const found = items.filter(item => quotes[item.id]?.status === 'OK').length;

  function renderItem({ item }: { item: CartItem }) {
    const adjust = (delta: number) => refresh(() =>
      api.updateCartItem(item.id, { quantity: item.quantity + delta })
    );
    return (
      <View style={styles.card}>
        <TouchableOpacity style={styles.product} accessibilityRole="checkbox"
          accessibilityState={{ checked: item.checked }} disabled={busy}
          onPress={() => refresh(() => api.updateCartItem(item.id, { checked: !item.checked }))}>
          <Ionicons name={item.checked ? 'checkbox' : 'square-outline'} size={25} color="#047857" />
          <View style={{ flex: 1 }}>
            <Text style={[styles.name, item.checked && styles.done]}>{item.name}</Text>
            {!!item.brand && <Text style={styles.caption}>{item.brand}</Text>}
            <Text style={styles.caption}>{item.checked ? 'Alındı' : 'Alınacak'}</Text>
          </View>
        </TouchableOpacity>
        <View style={styles.row}>
          <TouchableOpacity accessibilityLabel="Adedi azalt" style={styles.control}
            disabled={busy || item.quantity <= 1} onPress={() => adjust(-1)}>
            <Ionicons name="remove" size={20} color={item.quantity <= 1 ? '#9CA3AF' : '#047857'} />
          </TouchableOpacity>
          <Text style={styles.name}>{item.quantity} adet</Text>
          <TouchableOpacity accessibilityLabel="Adedi artır" style={styles.control}
            disabled={busy} onPress={() => adjust(1)}>
            <Ionicons name="add" size={20} color="#047857" />
          </TouchableOpacity>
          <TouchableOpacity style={{ marginLeft: 'auto', padding: 10 }} accessibilityLabel="Sepetten sil"
            disabled={busy} onPress={() => refresh(() => api.deleteCartItem(item.id))}>
            <Ionicons name="trash-outline" size={21} color="#B91C1C" />
          </TouchableOpacity>
        </View>
        {loadingPrice === item.id ? <ActivityIndicator color="#047857" /> : quotes[item.id] && (
          <ProductPrices quote={quotes[item.id]} disabled={busy || !!loadingPrice}
            retry={() => loadPrices([item.id])}
            select={id => loadPrices([item.id], id)} />
        )}
      </View>
    );
  }

  return (
    <View style={styles.page}>
      <View style={styles.row}>
        <Text style={styles.name}>{items.length - checked} çeşit kaldı</Text>
        <TouchableOpacity disabled={busy || !checked} style={{ marginLeft: 'auto', paddingVertical: 12 }}
          onPress={() => refresh(() => api.clearCheckedCartItems())}>
          <Text style={{ color: checked ? '#047857' : '#6B7280', fontWeight: '600' }}>Alınanları temizle</Text>
        </TouchableOpacity>
      </View>
      {items.length > 0 && (
        <View style={{ marginBottom: 10 }}>
          <TouchableOpacity style={styles.control} disabled={busy || !!loadingPrice}
            onPress={() => loadPrices(items.map(item => item.id), undefined, true)}>
            <Text style={{ textAlign: 'center', color: '#047857', fontWeight: '700' }}>
              {loadingPrice === 'locating' && !serverLocation ? 'Konum alınıyor…' : loadingPrice ? 'Fiyatlar alınıyor…' : serverLocation ? 'Fiyatları Göster' : 'Yakındaki Fiyatları Göster'}
            </Text>
          </TouchableOpacity>
          {!!locationError && <View>
            <Text style={styles.caption}>Fiyatlar şu an alınamadı</Text>
            <Text style={styles.caption}>Neden: {locationError}</Text>
          </View>}
          {permissionDenied && (
            <TouchableOpacity accessibilityRole="button" onPress={() => {
              Linking.openSettings().catch(() => setLocationError('Ayarlar açılamadı. Telefon ayarlarından konum izni verebilirsin.'));
            }}>
              <Text style={styles.action}>Uygulama ayarlarını aç</Text>
            </TouchableOpacity>
          )}
          <Text style={styles.caption}>{serverLocation
            ? 'Sunucuda ayarlanan bölgenin fiyatları gösterilir.'
            : 'Yaklaşık konumun, yakın şubeleri bulmak için sunucumuza ve fiyat sağlayıcısına iletilir.'}</Text>
          <Text style={styles.caption}>Fiyatlar marketfiyati.org.tr üzerinden alınır, şubeye göre değişebilir.</Text>
        </View>
      )}
      {!!error && <TouchableOpacity onPress={() => refresh()}>
        <Text style={{ color: '#B91C1C', paddingVertical: 10 }}>{error} Tekrar dene</Text>
      </TouchableOpacity>}
      <FlatList data={items} keyExtractor={item => item.id} renderItem={renderItem}
        onRefresh={() => refresh()} refreshing={busy && items.length > 0}
        ListFooterComponent={complete ? (
          <Text accessibilityLiveRegion="polite" style={styles.summary}>
            {items.length} üründen {found} tanesi için fiyat bulundu
          </Text>
        ) : undefined}
        ListEmptyComponent={busy ? <ActivityIndicator color="#047857" /> : error ? undefined : (
          <View style={styles.empty}>
            <Ionicons name="cart-outline" color="#047857" size={44} />
            <Text style={styles.name}>Sepetin boş</Text>
            <Text style={styles.caption}>Dolabım’da Bitirdim veya Barkodla Bitir ile sonraki alışverişine ürün ekleyebilirsin.</Text>
          </View>
        )} />
    </View>
  );
}

const styles = StyleSheet.create({
  summary: { color: '#065F46', fontWeight: '700', textAlign: 'center', paddingVertical: 16 },
  action: { color: '#047857', fontWeight: '700', paddingVertical: 10 },
  page: { flex: 1, paddingHorizontal: 16, backgroundColor: '#F9FAFB' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  card: { backgroundColor: '#FFFFFF', padding: 14, borderRadius: 16, marginBottom: 10, gap: 12 },
  product: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { color: '#111827', fontWeight: '700', fontSize: 15 },
  done: { textDecorationLine: 'line-through', color: '#6B7280' },
  caption: { color: '#6B7280', fontSize: 13, marginTop: 3 },
  control: { padding: 10, backgroundColor: '#ECFDF5', borderRadius: 10 },
  empty: { alignItems: 'center', gap: 10, marginTop: 54, paddingHorizontal: 22 },
});
