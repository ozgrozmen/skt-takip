import { Ionicons } from '@expo/vector-icons';
import { useBarcodeScanner } from './useBarcodeScanner';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { api } from '../services/api';
import {
  cancelScheduledNotification,
  scheduleExpiryLocalNotification,
} from '../services/notifications';
import { EntryMethod, OcrCandidate, Product } from '../types';
import {
  addDaysIso,
  displayDateToIso,
  isoToDisplayDate,
} from '../utils/dateUtils';

const CATEGORIES = [
  'Süt & Kahvaltılık',
  'Et & Tavuk',
  'Meyve & Sebze',
  'Fırın & Unlu',
  'Temel Gıda',
  'İçecek',
  'Atıştırmalık',
  'Diğer',
];

interface Props {
  editingProduct: Product | null;
  alertDaysBefore: number;
  onSaved: () => void;
  onCancelEdit: () => void;
}

export function AddProductScreen({
  editingProduct,
  alertDaysBefore,
  onSaved,
  onCancelEdit,
}: Props) {
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [barcode, setBarcode] = useState('');
  const [category, setCategory] = useState('Süt & Kahvaltılık');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('adet');
  const [expiryInput, setExpiryInput] = useState('');
  const [notes, setNotes] = useState('');
  const [entryMethod, setEntryMethod] = useState<EntryMethod>('MANUAL');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [ocrRawText, setOcrRawText] = useState('');
  const [ocrCandidates, setOcrCandidates] = useState<OcrCandidate[]>([]);

  const [barcodeMessage, setBarcodeMessage] = useState('');
  const [ocrLoading, setOcrLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setBarcodeMessage('');
    if (editingProduct) {
      setName(editingProduct.name);
      setBrand(editingProduct.brand || '');
      setBarcode(editingProduct.barcode || '');
      setCategory(editingProduct.category || 'Diğer');
      setQuantity(String(editingProduct.quantity));
      setUnit(editingProduct.unit || 'adet');
      setExpiryInput(isoToDisplayDate(editingProduct.expiryDateIso));
      setNotes(editingProduct.notes || '');
      setEntryMethod(editingProduct.entryMethod);
      setOcrRawText(editingProduct.ocrRawText || '');
      setOcrCandidates([]);
      setPhotoUri(null);
    } else {
      resetForm();
    }
  }, [editingProduct]);

  const resetForm = () => {
    setName('');
    setBrand('');
    setBarcode('');
    setBarcodeMessage('');
    setCategory('Süt & Kahvaltılık');
    setQuantity('1');
    setUnit('adet');
    setExpiryInput('');
    setNotes('');
    setEntryMethod('MANUAL');
    setPhotoUri(null);
    setOcrRawText('');
    setOcrCandidates([]);
  };

  const { openBarcodeScanner, scanner } = useBarcodeScanner(async scannedCode => {
    try {
      setBarcode(scannedCode);
      setEntryMethod((prev) => (prev === 'OCR' || prev === 'HYBRID' ? 'HYBRID' : 'BARCODE'));
      setBarcodeMessage('Ürün aranıyor…');
      const info = await api.lookupBarcode(scannedCode);
      if (info.found) {
        setName(info.name);
        if (info.brand) setBrand(info.brand);
        if (info.category) setCategory(info.category);
        setBarcodeMessage(info.name + ' bilgileri forma eklendi.');
      } else {
        setBarcodeMessage('Ürün bulunamadı. Barkod eklendi, ürün adını elle girebilirsiniz.');
      }
    } catch {
      setBarcodeMessage('Ürün sorgulanamadı. Barkod eklendi, ürün adını elle girebilirsiniz.');
    }
  }, setBarcodeMessage);

  const handlePickOrTakeExpiryPhoto = async (useCamera: boolean) => {
    try {
      if (useCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('İzin Gerekli', 'SKT fotoğrafı çekmek için kamera izni vermelisiniz.');
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert('İzin Gerekli', 'Fotoğraf seçmek için galeri izni vermelisiniz.');
          return;
        }
      }

      const pickerResult = useCamera
        ? await ImagePicker.launchCameraAsync({ quality: 1, allowsEditing: true, exif: true })
        : await ImagePicker.launchImageLibraryAsync({ quality: 1, allowsEditing: true, exif: true });

      if (pickerResult.canceled || !pickerResult.assets?.[0]?.uri) return;

      const asset = pickerResult.assets[0];
      setOcrLoading(true);
      setOcrCandidates([]);
      setOcrRawText('');
      if (!editingProduct) setExpiryInput('');
      setEntryMethod((prev) => (prev === 'BARCODE' ? 'HYBRID' : 'OCR'));

      // EXIF yönünü piksel verisine işleyip en uzun kenarı ~1280 px olan JPEG olarak sıkıştır
      const manipContext = ImageManipulator.manipulate(asset.uri);
      if (Math.max(asset.width, asset.height) > 1280) {
        manipContext.resize(asset.width >= asset.height ? { width: 1280 } : { height: 1280 });
      }
      const renderedImage = await manipContext.renderAsync();
      const preparedImage = await renderedImage.saveAsync({
        compress: 0.85,
        format: SaveFormat.JPEG,
      });

      const uri = preparedImage.uri;
      setPhotoUri(uri);

      const result = await api.scanExpiryImage(uri);
      console.log('[MOBILE][AddProduct] OCR özeti:', {
        provider: result.provider ?? null,
        bestDate: result.bestDate ?? null,
        confidence: result.confidence ?? null,
      });
      setOcrRawText(result.rawText || '');
      setOcrCandidates(result.candidates || []);

      if (result.detectedProductName && !name.trim()) {
        setName(result.detectedProductName);
      }
      if (result.detectedBrand && !brand.trim()) {
        setBrand(result.detectedBrand);
      }
      if (result.detectedCategory && CATEGORIES.includes(result.detectedCategory)) {
        setCategory(result.detectedCategory);
      }
      if (
        result.provider === 'GEMINI' ||
        result.provider === 'AI_VISION' ||
        result.provider === 'HYBRID'
      ) {
        setEntryMethod('HYBRID');
      }

      if (result.bestDate) {
        const displayDate = isoToDisplayDate(result.bestDate);
        setExpiryInput(displayDate);
        Alert.alert(
          'SKT Tespit Edildi',
          `${result.detectedProductName ? `Ürün: ${result.detectedProductName}\n` : ''}Okunan tarih: ${displayDate}. Yanlışsa aşağıdan düzeltebilirsiniz.`
        );
      } else {
        Alert.alert(
          'Tarih Okunamadı',
          'Şu an tarih okunamadı, lütfen tarihi elle girin'
        );
      }
    } catch {
      Alert.alert(
        'Tarih Okunamadı',
        'Şu an tarih okunamadı, lütfen tarihi elle girin'
      );
    } finally {
      setOcrLoading(false);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Eksik Bilgi', 'Lütfen ürün adını girin.');
      return;
    }

    const isoDate = displayDateToIso(expiryInput);
    if (!isoDate) {
      Alert.alert(
        'Geçersiz Tarih',
        'Lütfen son kullanma tarihini GG.AA.YYYY formatında girin (ör. 20.12.2026).'
      );
      return;
    }

    setSaving(true);
    try {
      if (editingProduct) {
        await cancelScheduledNotification(editingProduct.localNotificationId);
      }

      const localNotificationId = await scheduleExpiryLocalNotification(
        name.trim(),
        isoDate,
        alertDaysBefore
      );

      const parsedQty = Number(quantity.replace(',', '.')) || 1;

      if (editingProduct) {
        await api.updateProduct(editingProduct.id, {
          name: name.trim(),
          brand: brand.trim() || null,
          barcode: barcode.trim() || null,
          category,
          quantity: parsedQty,
          unit: unit.trim() || 'adet',
          expiryDate: isoDate,
          notes: notes.trim() || null,
          localNotificationId,
        });
      } else {
        await api.createProduct({
          name: name.trim(),
          brand: brand.trim() || null,
          barcode: barcode.trim() || null,
          category,
          quantity: parsedQty,
          unit: unit.trim() || 'adet',
          expiryDate: isoDate,
          entryMethod,
          ocrRawText: ocrRawText || null,
          notes: notes.trim() || null,
          localNotificationId,
        });
      }

      Alert.alert(
        'Kaydedildi',
        `${name.trim()} eklendi. SKT’ye ${alertDaysBefore} gün kala telefonunuza bildirim gönderilecek.`
      );
      resetForm();
      onSaved();
    } catch (err) {
      Alert.alert('Kayıt Hatası', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.sectionTitle}>
        {editingProduct ? 'Ürünü Düzenle' : 'Hızlı Tarama Seçenekleri'}
      </Text>

      <View style={styles.scanGrid}>
        <TouchableOpacity
          style={[styles.scanCard, { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}
          onPress={() => handlePickOrTakeExpiryPhoto(true)}
        >
          <Ionicons name="camera" size={26} color="#059669" />
          <Text style={styles.scanCardTitle}>SKT Fotoğrafı Çek</Text>
          <Text style={styles.scanCardSub}>Ücretsiz OCR ile tarih oku</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.scanCard, { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE' }]}
          onPress={openBarcodeScanner}
        >
          <Ionicons name="barcode-outline" size={26} color="#2563EB" />
          <Text style={styles.scanCardTitle}>Barkod Okut</Text>
          <Text style={styles.scanCardSub}>Ürün adını otomatik getir</Text>
        </TouchableOpacity>
      </View>

      {!!barcodeMessage && (
        <Text accessibilityLiveRegion="polite" style={styles.barcodeMessage}>
          {barcodeMessage}
        </Text>
      )}

      <Text style={styles.galleryLinkText}>
        İpucu: Kırpma ekranında sadece SKT / TETT tarih bölgesini seçin.
      </Text>

      <TouchableOpacity
        style={styles.galleryLink}
        onPress={() => handlePickOrTakeExpiryPhoto(false)}
      >
        <Ionicons name="images-outline" size={16} color="#4B5563" />
        <Text style={styles.galleryLinkText}>Galeriden SKT fotoğrafı seç</Text>
      </TouchableOpacity>

      {ocrLoading && (
        <View style={styles.ocrLoadingBox}>
          <ActivityIndicator color="#059669" />
          <Text style={styles.ocrLoadingText}>Fotoğraftan son kullanma tarihi okunuyor...</Text>
        </View>
      )}

      {photoUri && (
        <View style={styles.previewCard}>
          <Image source={{ uri: photoUri }} style={styles.previewImage} resizeMode="cover" />
          {ocrCandidates.length > 0 && (
            <View style={{ marginTop: 8 }}>
              <Text style={styles.candidateTitle}>Tespit Edilen Tarih Adayları (Seçmek için dokunun):</Text>
              <View style={styles.candidateRow}>
                {ocrCandidates.map((cand) => (
                  <TouchableOpacity
                    key={cand.isoDate}
                    style={styles.candidatePill}
                    onPress={() => setExpiryInput(isoToDisplayDate(cand.isoDate))}
                  >
                    <Text style={styles.candidateText}>
                      {isoToDisplayDate(cand.isoDate)} ({cand.confidence})
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}
          {ocrRawText.length > 0 && (
            <Text style={styles.rawTextPreview} numberOfLines={2}>
              OCR Metni: {ocrRawText}
            </Text>
          )}
        </View>
      )}

      <View style={styles.formCard}>
        <Text style={styles.label}>Ürün Adı *</Text>
        <TextInput
          style={styles.input}
          placeholder="Örn. Tam Yağlı Süt, Kaşar Peyniri, Yumurta"
          value={name}
          onChangeText={setName}
        />

        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Marka (Opsiyonel)</Text>
            <TextInput
              style={styles.input}
              placeholder="Örn. Sütaş"
              value={brand}
              onChangeText={setBrand}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Barkod</Text>
            <TextInput
              style={styles.input}
              placeholder="869..."
              keyboardType="numeric"
              value={barcode}
              onChangeText={setBarcode}
            />
          </View>
        </View>

        <Text style={styles.label}>Son Kullanma Tarihi (GG.AA.YYYY) *</Text>
        <TextInput
          style={[styles.input, styles.dateInput]}
          placeholder="20.12.2026"
          keyboardType="numbers-and-punctuation"
          value={expiryInput}
          onChangeText={setExpiryInput}
        />

        <View style={styles.quickDateRow}>
          {[
            { label: 'Bugün', days: 0 },
            { label: '+2 Gün', days: 2 },
            { label: '+5 Gün', days: 5 },
            { label: '+1 Hafta', days: 7 },
            { label: '+1 Ay', days: 30 },
          ].map((item) => (
            <TouchableOpacity
              key={item.label}
              style={styles.quickDateChip}
              onPress={() => setExpiryInput(isoToDisplayDate(addDaysIso(item.days)))}
            >
              <Text style={styles.quickDateText}>{item.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>Kategori</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
          <View style={styles.categoryRow}>
            {CATEGORIES.map((cat) => (
              <TouchableOpacity
                key={cat}
                style={[styles.catChip, category === cat && styles.catChipActive]}
                onPress={() => setCategory(cat)}
              >
                <Text style={[styles.catText, category === cat && styles.catTextActive]}>
                  {cat}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Miktar</Text>
            <TextInput
              style={styles.input}
              keyboardType="decimal-pad"
              value={quantity}
              onChangeText={setQuantity}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Birim</Text>
            <TextInput
              style={styles.input}
              placeholder="adet / litre / gr"
              value={unit}
              onChangeText={setUnit}
            />
          </View>
        </View>

        <Text style={styles.label}>Notlar</Text>
        <TextInput
          style={styles.input}
          placeholder="Örn. Açıldı, alt rafta..."
          value={notes}
          onChangeText={setNotes}
        />

        <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving}>
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.saveBtnText}>
              {editingProduct ? 'Değişiklikleri Kaydet' : 'Dolaba Kaydet ve Bildirim Kur'}
            </Text>
          )}
        </TouchableOpacity>

        {editingProduct && (
          <TouchableOpacity style={styles.cancelBtn} onPress={onCancelEdit}>
            <Text style={styles.cancelBtnText}>Düzenlemeyi İptal Et</Text>
          </TouchableOpacity>
        )}
      </View>

      {scanner}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB' },
  content: { padding: 16, paddingBottom: 40 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#111827', marginBottom: 10 },
  scanGrid: { flexDirection: 'row', gap: 10 },
  barcodeMessage: { color: '#1E40AF', fontSize: 14, marginVertical: 8 },
  scanCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    alignItems: 'center',
  },
  scanCardTitle: { fontSize: 14, fontWeight: '700', color: '#111827', marginTop: 6 },
  scanCardSub: { fontSize: 11, color: '#4B5563', marginTop: 2, textAlign: 'center' },
  galleryLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  galleryLinkText: { fontSize: 13, color: '#4B5563', fontWeight: '600' },
  ocrLoadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#ECFDF5',
    padding: 12,
    borderRadius: 12,
    marginBottom: 12,
  },
  ocrLoadingText: { fontSize: 13, color: '#047857', fontWeight: '600' },
  previewCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 12,
  },
  previewImage: { width: '100%', height: 140, borderRadius: 10 },
  candidateTitle: { fontSize: 12, fontWeight: '700', color: '#374151', marginBottom: 6 },
  candidateRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  candidatePill: {
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  candidateText: { fontSize: 12, fontWeight: '700', color: '#065F46' },
  rawTextPreview: { fontSize: 11, color: '#6B7280', marginTop: 6 },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  label: { fontSize: 12, fontWeight: '700', color: '#374151', marginBottom: 6, marginTop: 10 },
  input: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#F9FAFB',
    color: '#111827',
  },
  dateInput: { fontWeight: '700', fontSize: 16, color: '#065F46' },
  row: { flexDirection: 'row', gap: 10 },
  quickDateRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  quickDateChip: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  quickDateText: { fontSize: 12, fontWeight: '600', color: '#374151' },
  categoryRow: { flexDirection: 'row', gap: 8 },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: '#F3F4F6',
  },
  catChipActive: { backgroundColor: '#059669' },
  catText: { fontSize: 12, fontWeight: '600', color: '#374151' },
  catTextActive: { color: '#FFFFFF' },
  saveBtn: {
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 18,
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  cancelBtn: { alignItems: 'center', paddingVertical: 12, marginTop: 6 },
  cancelBtnText: { color: '#6B7280', fontWeight: '600' },
});
