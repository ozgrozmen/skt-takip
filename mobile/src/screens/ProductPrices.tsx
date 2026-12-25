import React, { useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CartPrice } from '../types';

const reasons: Record<string, string> = {
  LOCATION_MISSING: 'Konum alınamadı',
  NO_BRANCHES: 'Yakında şube bulunamadı',
  PROVIDER_HTTP_ERROR: 'Fiyat servisi isteği reddetti veya hata döndürdü',
  PROVIDER_TIMEOUT: 'Fiyat servisi zamanında yanıt vermedi',
  PROVIDER_NETWORK: 'Fiyat servisine ulaşılamadı',
  PROVIDER_PAUSED: 'Fiyat servisi geçici olarak beklemede. Bir dakika sonra tekrar dene',
  DB_ERROR: 'Fiyat veritabanına erişilemedi',
  PARSE_ERROR: 'Fiyat servisi yanıtı okunamadı',
  SELECTION_EXPIRED: 'Ürün seçiminin süresi doldu',
  API_TIMEOUT: 'Sunucu zamanında yanıt vermedi',
  API_NETWORK: 'Sunucuya ulaşılamadı',
  API_ERROR: 'Sunucu isteği tamamlayamadı',
};

type Offer = CartPrice['offers'][number];
const markets: Record<string, string> = {
  bim: 'BİM', sok: 'ŞOK', a101: 'A101', migros: 'Migros', carrefour: 'CarrefourSA',
  tarim_kredi: 'Tarım Kredi',
};

function updated(offer: Offer, fetchedAt: string | null) {
  const source = offer.indexTime?.match(/^(\d{2}\.\d{2})\.\d{4}\s+(\d{2}:\d{2})/);
  if (source) return source[1] + ' ' + source[2];
  if (!fetchedAt) return null;
  const date = new Date(fetchedAt);
  if (Number.isNaN(date.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return pad(date.getDate()) + '.' + pad(date.getMonth() + 1) + ' ' +
    pad(date.getHours()) + ':' + pad(date.getMinutes());
}

function OfferRow({ offer, best, fetchedAt }: { offer: Offer; best?: boolean; fetchedAt: string | null }) {
  const market = markets[offer.market.toLowerCase()] ?? offer.market.replace(/_/g, ' ');
  const price = offer.price.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const meters = offer.distanceMeters;
  const distance = meters == null ? null : meters < 1000 ? Math.round(meters) + ' m' :
    (meters / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1 }) + ' km';
  const branch = [offer.depotName, distance].filter(Boolean).join(' · ');
  const time = updated(offer, fetchedAt);
  return (
    <View style={[styles.offer, best && styles.best]}>
      <View style={styles.line}>
        <Text style={[styles.title, best && styles.green]}>
          {best ? 'En uygun: ' : ''}{market} {price} ₺
          {!!offer.unitPrice && <Text style={styles.unit}> ({offer.unitPrice})</Text>}
        </Text>
        {offer.discount && <Text style={styles.badge}>İndirimli</Text>}
      </View>
      {!!branch && <Text style={styles.caption}>{branch}</Text>}
      {!!time && <Text style={styles.caption}>Güncelleme: {time}</Text>}
    </View>
  );
}

export function ProductPrices({ quote, disabled, select, retry }: {
  quote: CartPrice;
  disabled: boolean;
  select: (id: string) => void;
  retry: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const close = () => setChoosing(false);
  const reason = quote.errorCode && Object.prototype.hasOwnProperty.call(reasons, quote.errorCode)
    ? reasons[quote.errorCode] : reasons.API_ERROR;
  if (quote.status === 'NOT_FOUND') {
    return (
      <View>
        <Text style={styles.caption}>Bu ürün için yakındaki marketlerde fiyat bulunamadı</Text>
        {!!quote.errorCode && <Text style={styles.caption}>Neden: {reason}</Text>}
      </View>
    );
  }
  if (quote.status === 'AMBIGUOUS' && quote.candidates?.length) return (
    <View>
      <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={() => setChoosing(true)}>
        <Text style={styles.action}>Ürünü seç</Text>
      </TouchableOpacity>
      <Modal visible={choosing} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.backdrop}>
          <View style={styles.dialog}>
            <Text style={styles.title}>Ürünü seç</Text>
            <ScrollView>
              {quote.candidates.map(product => (
                <TouchableOpacity key={product.id} style={styles.option} disabled={disabled}
                  onPress={() => { close(); select(product.id); }}>
                  <Text style={styles.title}>{product.title}</Text>
                  <Text style={styles.caption}>{[product.brand, product.weight].filter(Boolean).join(' · ')}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity onPress={close}><Text style={styles.action}>Vazgeç</Text></TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
  if (quote.status !== 'OK' || !quote.offers?.length) return (
    <View style={styles.line}>
      <View style={{ flexShrink: 1 }}>
        <Text style={styles.caption}>Fiyatlar şu an alınamadı</Text>
        <Text style={styles.caption}>Neden: {reason}</Text>
      </View>
      <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={retry}>
        <Text style={styles.action}>Tekrar dene</Text>
      </TouchableOpacity>
    </View>
  );
  const [best, ...others] = quote.offers;
  return (
    <View>
      {quote.warningCode === 'DB_ERROR' && (
        <Text style={styles.caption}>Fiyat gösteriliyor. Eşleşme veya fiyat kaydı yapılamadı.</Text>
      )}
      <OfferRow offer={best} best fetchedAt={quote.fetchedAt} />
      {!!quote.matchedProduct && <Text style={styles.caption}>Eşleşen: {quote.matchedProduct.title}</Text>}
      {others.length > 0 && (
        <TouchableOpacity accessibilityRole="button" accessibilityState={{ expanded }}
          onPress={() => setExpanded(prev => !prev)}>
          <Text style={styles.action}>Diğer marketler ({others.length}) {expanded ? '▴' : '▾'}</Text>
        </TouchableOpacity>
      )}
      {expanded && others.map(offer => (
        <OfferRow key={offer.market} offer={offer} fetchedAt={quote.fetchedAt} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  offer: { borderRadius: 10, padding: 10, marginBottom: 4 },
  best: { backgroundColor: '#ECFDF5' },
  green: { color: '#065F46' },
  title: { fontSize: 15, fontWeight: '700', color: '#111827', flexShrink: 1 },
  unit: { fontSize: 13, fontWeight: '500' },
  caption: { fontSize: 12, color: '#606977', marginTop: 4 },
  badge: { fontSize: 11, fontWeight: '700', color: '#92400E', backgroundColor: '#FEF3C7', padding: 5, borderRadius: 6 },
  action: { color: '#047857', fontWeight: '700', paddingVertical: 12 },
  line: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  backdrop: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(17,24,39,0.45)' },
  dialog: { backgroundColor: '#FFF', padding: 18, borderRadius: 16, maxHeight: '80%', gap: 8 },
  option: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#D1D5DB' },
});
