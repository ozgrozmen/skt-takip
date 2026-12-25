import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { api } from '../services/api';
import { RecipeSuggestion } from '../types';

interface Props {
  refreshKey: number;
  focusProductId?: string | null;
  focusProductName?: string | null;
  onClearFocus: () => void;
}

export function RecipesScreen({
  refreshKey,
  focusProductId,
  focusProductName,
  onClearFocus,
}: Props) {
  const [urgentProducts, setUrgentProducts] = useState<
    Array<{ id: string; name: string; daysRemaining: number }>
  >([]);
  const [suggestions, setSuggestions] = useState<RecipeSuggestion[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reminders, setReminders] = useState<typeof urgentProducts>([]);
  const list = useRef<FlatList<RecipeSuggestion>>(null);

  const loadRecipes = useCallback(async () => {
    try {
      const res = await api.getRecipeSuggestions(focusProductId || undefined);
      setUrgentProducts(res.urgentProducts);
      setReminders(res.readyToEatReminders ?? []);
      setSuggestions(res.suggestions);
    } catch (err) {
      Alert.alert('Hata', (err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [focusProductId]);

  useEffect(() => {
    loadRecipes();
  }, [loadRecipes, refreshKey]);

  const showBestRecipe = () => {
    if (!suggestions.length) {
      Alert.alert('Uygun tarif bulunamadı', 'Dolabına birbiriyle uyumlu yemek veya tatlı malzemeleri ekleyebilirsin.');
      return;
    }
    setExpandedId(suggestions[0].id);
    list.current?.scrollToOffset({ offset: 0, animated: true });
  };

  const renderRecipe = ({ item }: { item: RecipeSuggestion }) => {
    const isExpanded = expandedId === item.id;
    return (
      <TouchableOpacity
        activeOpacity={0.9}
        style={styles.card}
        onPress={() => setExpandedId(isExpanded ? null : item.id)}
      >
        <View style={styles.cardTop}>
          <View style={{ flex: 1 }}>
            <View style={styles.titleRow}>
              <Text style={styles.recipeTitle}>{item.title}</Text>

            </View>
            <Text style={styles.recipeDesc}>{item.description}</Text>
          </View>
          <View style={styles.matchCircle}>
            <Text style={styles.matchText}>%{item.matchPercentage}</Text>
            <Text style={styles.matchSub}>uyum</Text>
          </View>
        </View>

        {item.matchedUrgentProducts.length > 0 && (
          <View style={styles.urgentRow}>
            <Ionicons name="flame" size={14} color="#B45309" />
            <Text style={styles.urgentLabel}>Kurtarılan ürün:</Text>
            <View style={styles.urgentChips}>
              {item.matchedUrgentProducts.map((p) => (
                <View key={p.id} style={styles.urgentChip}>
                  <Text style={styles.urgentChipText}>
                    {p.name} ({p.daysRemaining === 0 ? 'Bugün' : `${p.daysRemaining}g`})
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        <View style={styles.metaRow}>
          <Text style={styles.metaText}>
            ⏱ {item.prepMinutes + item.cookMinutes} dk • 🍽 {item.servings} kişilik • {item.difficulty}
          </Text>
          <Ionicons
            name={isExpanded ? 'chevron-up' : 'chevron-down'}
            size={18}
            color="#6B7280"
          />
        </View>

        {isExpanded && (
          <View style={styles.expandedBox}>
            <Text style={styles.subHeading}>Malzemeler</Text>
            {item.ingredients.map((ing, idx) => (
              <View key={`${ing.name}-${idx}`} style={styles.ingRow}>
                <Ionicons
                  name={ing.inPantry ? 'checkmark-circle' : 'ellipse-outline'}
                  size={16}
                  color={ing.inPantry ? '#059669' : '#9CA3AF'}
                />
                <Text style={[styles.ingText, ing.inPantry && styles.ingInPantry]}>
                  {ing.name} {ing.amount ? `(${ing.amount})` : ''}{' '}
                  {ing.inPantry ? '• Dolapta var' : ing.isOptional ? '• İsteğe bağlı' : ''}
                </Text>
              </View>
            ))}

            <Text style={[styles.subHeading, { marginTop: 12 }]}>Hazırlanışı</Text>
            {item.instructions.map((step, idx) => (
              <Text key={idx} style={styles.stepText}>
                {idx + 1}. {step}
              </Text>
            ))}
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.banner}>
        <View style={{ flex: 1 }}>
          <Text style={styles.bannerTitle}>
            {focusProductName
              ? `${focusProductName} için Tarifler`
              : urgentProducts.length > 0
                ? `${urgentProducts.length} Acil Ürün İçin Kurtarma Tarifleri`
                : 'Dolabına Uygun Yemek Tarifleri'}
          </Text>
          <Text style={styles.bannerSub}>
            {urgentProducts.length > 0
              ? `Yaklaşanlar: ${urgentProducts.map((u) => u.name).join(', ')}`
              : 'SKT yaklaşan ürünleriniz önceliklendirilerek sıralanır.'}
          </Text>
        </View>
        {focusProductId && (
          <TouchableOpacity onPress={onClearFocus} style={styles.clearFocusBtn}>
            <Text style={styles.clearFocusText}>Tümünü Gör</Text>
          </TouchableOpacity>
        )}
      </View>

      <TouchableOpacity
        style={styles.recipeActionBtn}
        onPress={showBestRecipe}
        disabled={loading}
      >
        <Ionicons name="restaurant-outline" size={18} color="#FFFFFF" />
        <Text style={styles.recipeActionText}>Dolabıma En Uygun Tarifi Aç</Text>
      </TouchableOpacity>

      {loading ? (
        <ActivityIndicator size="large" color="#059669" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          ref={list}
          data={suggestions}
          ListFooterComponent={
            <View>
              {reminders.map(product => (
                <View key={product.id} style={styles.banner}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.bannerTitle}>{product.name}</Text>
                    <Text style={styles.bannerSub}>
                      Bu ürünü yakında tüket. {product.daysRemaining === 0 ? 'Son gün bugün.' : product.daysRemaining + ' gün kaldı.'}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          }
          keyExtractor={(item) => item.id}
          renderItem={renderRecipe}
          contentContainerStyle={{ paddingBottom: 100 }}
          refreshControl={<RefreshControl refreshing={false} onRefresh={loadRecipes} />}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Ionicons name="restaurant-outline" size={44} color="#9CA3AF" />
              <Text style={styles.emptyText}>
                Dolabındaki ürünlere uygun tarif bulunamadı. Doğrudan tüketilen ürünleri SKT’ye kadar tüketmeyi unutma.
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F9FAFB', paddingHorizontal: 16, paddingTop: 12 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  bannerTitle: { fontSize: 15, fontWeight: '800', color: '#92400E' },
  bannerSub: { fontSize: 12, color: '#B45309', marginTop: 2 },
  clearFocusBtn: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  clearFocusText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  recipeActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 12,
    marginBottom: 12,
  },
  recipeActionText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    padding: 14,
    marginBottom: 10,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  recipeTitle: { fontSize: 16, fontWeight: '800', color: '#111827' },
  recipeDesc: { fontSize: 13, color: '#4B5563', marginTop: 4, lineHeight: 18 },
  matchCircle: {
    backgroundColor: '#ECFDF5',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  matchText: { fontSize: 14, fontWeight: '800', color: '#059669' },
  matchSub: { fontSize: 10, color: '#047857' },
  urgentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
    backgroundColor: '#FEF3C7',
    padding: 8,
    borderRadius: 10,
  },
  urgentLabel: { fontSize: 11, fontWeight: '700', color: '#92400E' },
  urgentChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  urgentChip: { backgroundColor: '#FFFFFF', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  urgentChipText: { fontSize: 11, fontWeight: '700', color: '#B45309' },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  metaText: { fontSize: 12, color: '#6B7280', fontWeight: '600' },
  expandedBox: {
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    marginTop: 10,
    paddingTop: 10,
  },
  subHeading: { fontSize: 13, fontWeight: '800', color: '#111827', marginBottom: 6 },
  ingRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  ingText: { fontSize: 13, color: '#4B5563' },
  ingInPantry: { color: '#065F46', fontWeight: '600' },
  stepText: { fontSize: 13, color: '#374151', marginBottom: 6, lineHeight: 19 },
  emptyBox: { alignItems: 'center', marginTop: 40, paddingHorizontal: 24 },
  emptyText: { textAlign: 'center', color: '#6B7280', marginTop: 10, lineHeight: 20 },
});
