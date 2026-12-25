import { RECIPES } from '../prisma/seed';
import { classifyProduct } from '../src/utils/productType';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  doesProductMatchIngredient,
  rankRecipesAgainstPantry,
} from '../src/services/recipeService';
import { buildExpiryAlertContent } from '../src/services/notificationService';
import { normalizeIngredientKey } from '../src/utils/normalize';

test('normalizeIngredientKey handles Turkish characters and grocery stop words', () => {
  assert.equal(normalizeIngredientKey('Tam Yağlı Süt 1L'), 'sut');
  assert.equal(normalizeIngredientKey('Kaşar Peyniri'), 'kasar peynir');
});

test('doesProductMatchIngredient matches branded grocery items to recipe ingredients', () => {
  assert.equal(doesProductMatchIngredient('Sütaş Tam Yağlı Süt', 'sut'), true);
  assert.equal(doesProductMatchIngredient('Organik Köy Yumurtası', 'yumurta'), true);
  assert.equal(doesProductMatchIngredient('Kırmızı Mercimek', 'makarna'), false);
});

test('rankRecipesAgainstPantry prioritizes recipes rescuing urgent products', () => {
  const pantry = [
    { id: '1', name: 'Sütaş Süt', normalizedName: 'sut', daysRemaining: 1, isUrgent: true },
    { id: '2', name: 'Yumurta', normalizedName: 'yumurta', daysRemaining: 2, isUrgent: true },
    { id: '3', name: 'Makarna', normalizedName: 'makarna', daysRemaining: 60, isUrgent: false },
  ];

  const recipes = [
    {
      id: 'r1',
      title: 'Sade Makarna',
      description: 'Makarna',
      category: 'Ana Yemek',
      prepMinutes: 5,
      cookMinutes: 10,
      servings: 2,
      difficulty: 'Kolay',
      instructions: ['Haşla'],
      source: 'CATALOG',
      ingredients: [{ name: 'Makarna', normalizedName: 'makarna', amount: '200g', isOptional: false }],
    },
    {
      id: 'r2',
      title: 'Sütlü Omlet',
      description: 'Yumurta ve süt kurtaran omlet',
      category: 'Kahvaltı',
      prepMinutes: 5,
      cookMinutes: 8,
      servings: 1,
      difficulty: 'Kolay',
      instructions: ['Çırp ve pişir'],
      source: 'CATALOG',
      ingredients: [
        { name: 'Yumurta', normalizedName: 'yumurta', amount: '2 adet', isOptional: false },
        { name: 'Süt', normalizedName: 'sut', amount: '2 yemek kaşığı', isOptional: false },
      ],
    },
  ];

  const ranked = rankRecipesAgainstPantry(recipes, pantry);
  assert.equal(ranked[0].id, 'r2');
  assert.equal(ranked[0].matchedUrgentProducts.length, 2);
  assert.equal(ranked[0].matchPercentage, 100);
});

test('buildExpiryAlertContent generates Turkish 2-day warning message', () => {
  const alert = buildExpiryAlertContent('Pınar Süt', 2);
  assert.equal(alert.type, 'EXPIRY_2_DAYS');
  assert.match(alert.title, /Son 2 Gün/);
  assert.match(alert.body, /tarif/i);
});

const catalog = RECIPES.map(recipe => ({
  ...recipe, id: recipe.title, source: 'CATALOG',
  ingredients: recipe.ingredients.map(ing => ({
    ...ing, normalizedName: normalizeIngredientKey(ing.name),
    amount: ing.amount ?? null, isOptional: ing.isOptional ?? false,
  })),
}));

function rank(...names: string[]) {
  return rankRecipesAgainstPantry(catalog, names.map((name, i) => ({
    id: String(i), name, normalizedName: normalizeIngredientKey(name),
    daysRemaining: 1, isUrgent: true,
  })));
}

test('product classification handles Turkish case, names and category hints', () => {
  for (const name of ['SÜT', 'Yumurta', 'Kaşar Peyniri', 'Muz', 'Et', 'Makarna'])
    assert.equal(classifyProduct(name), 'COOKABLE');
  for (const name of ['Damak Ala Beyaz Gofret', 'BİSKÜVİ', 'Sütlü Çikolata', 'Dondurma'])
    assert.equal(classifyProduct(name, 'Atıştırmalık'), 'DESSERT_USABLE');
  for (const name of ['PATATES CİPSİ', 'Meyve Suyu', 'Gazlı İçecek'])
    assert.equal(classifyProduct(name), 'READY_TO_EAT');
  assert.equal(classifyProduct('Kivi', 'Meyve & Sebze'), 'COOKABLE');
});

test('wafer alone matches only desserts and never gives full coverage', () => {
  const results = rank('Damak Ala Beyaz Gofret');
  assert.ok(results.length > 0);
  assert.ok(results.every(r => r.category === 'Tatlı' && r.matchPercentage === 50));
  assert.deepEqual(rank(), []);
  assert.deepEqual(rank('Patates Cipsi'), []);
  assert.ok(rank('Patates Cipsi', 'Yumurta').every(r => !r.matchedIngredients.includes('Patates')));
  assert.ok(rank('Sütlü Gofret').every(r => !r.matchedIngredients.includes('Süt')));
});

test('coverage counts required ingredients only and excludes insufficient matches', () => {
  const menemen = (...items: string[]) => rank(...items).find(r => r.title === 'Menemen');
  assert.equal(menemen('Yumurta', 'Zeytinyağı'), undefined);
  const partial = menemen('Yumurta', 'Domates', 'Zeytinyağı');
  assert.equal(partial?.matchPercentage, 67);
  assert.deepEqual(partial?.missingIngredients, ['Yeşil Biber']);
  assert.equal(menemen('Yumurta', 'Domates', 'Yeşil Biber')?.matchPercentage, 100);
  assert.equal(rank('Gofret', 'Yoğurt').find(r => r.title === 'Gofretli Yoğurt Kasesi')?.matchPercentage, 100);
  assert.equal(new Set(RECIPES.map(r => r.title)).size, RECIPES.length);
});
