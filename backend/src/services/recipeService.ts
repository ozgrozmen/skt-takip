import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { getDaysRemaining } from '../utils/dateParser';
import { extractIngredientTokens, normalizeText } from '../utils/normalize';

import { classifyProduct } from '../utils/productType';

export interface PantryItemForMatching {
  category?: string;
  id: string;
  name: string;
  normalizedName: string;
  daysRemaining: number;
  isUrgent: boolean;
}

export interface RecipeSuggestion {
  id: string;
  title: string;
  description: string;
  category: string;
  prepMinutes: number;
  cookMinutes: number;
  servings: number;
  difficulty: string;
  instructions: string[];
  source: 'CATALOG' | 'AI';
  score: number;
  matchPercentage: number;
  matchedUrgentProducts: Array<{ id: string; name: string; daysRemaining: number }>;
  matchedIngredients: string[];
  missingIngredients: string[];
  ingredients: Array<{ name: string; amount: string | null; isOptional: boolean; inPantry: boolean }>;
}

/**
 * Checks if a pantry product name matches a recipe ingredient using normalized tokens.
 */
export function doesProductMatchIngredient(
  productName: string,
  ingredientNormalized: string
): boolean {
  const normProd = normalizeText(productName);
  const normIng = normalizeText(ingredientNormalized);
  if (!normProd || !normIng) return false;

  const productTokens = extractIngredientTokens(productName);
  const ingredientTokens = extractIngredientTokens(ingredientNormalized);
  return ingredientTokens.length > 0 && ingredientTokens.every((token) => productTokens.includes(token));
}

export function rankRecipesAgainstPantry<
  T extends {
    id: string;
    title: string;
    description: string;
    category: string;
    prepMinutes: number;
    cookMinutes: number;
    servings: number;
    difficulty: string;
    instructions: string[];
    source: string;
    ingredients: Array<{ name: string; normalizedName: string; amount: string | null; isOptional: boolean }>;
  }
>(recipes: T[], pantryItems: PantryItemForMatching[]): RecipeSuggestion[] {
  const suggestions: RecipeSuggestion[] = [];

  const eligible = pantryItems
    .map(item => ({ ...item, type: classifyProduct(item.name, item.category) }))
    .filter(item => item.type !== 'READY_TO_EAT');

  for (const recipe of recipes) {
    const isDessert = normalizeText(recipe.category) === 'tatli';
    const usedProducts = new Set<string>();
    const matchedUrgentMap = new Map<string, { id: string; name: string; daysRemaining: number }>();
    const matchedIngredients: string[] = [];
    const missingIngredients: string[] = [];

    // Match required ingredients first so an optional ingredient cannot take their product.
    const ordered = [...recipe.ingredients].sort((a, b) =>
      Number(a.isOptional) - Number(b.isOptional) || b.name.length - a.name.length);
    const detailedIngredients = ordered.map((ing) => {
      const ingredientType = classifyProduct(ing.name);
      const match = eligible.find(item =>
        !usedProducts.has(item.id) &&
        (item.type === 'COOKABLE' || (isDessert && ingredientType === 'DESSERT_USABLE')) &&
        doesProductMatchIngredient(item.name, ing.name)
      );
      const inPantry = Boolean(match);

      if (match) {
        usedProducts.add(match.id);
        matchedIngredients.push(ing.name);
        if (match.isUrgent) {
          const { id, name, daysRemaining } = match;
          matchedUrgentMap.set(id, { id, name, daysRemaining });
        }
      } else if (!ing.isOptional) {
        missingIngredients.push(ing.name);
      }

      return {
        name: ing.name,
        amount: ing.amount,
        isOptional: ing.isOptional,
        inPantry,
      };
    });

    const totalRequired = recipe.ingredients.filter(i => !i.isOptional).length;
    const matchedRequiredCount = totalRequired - missingIngredients.length;
    if (totalRequired < 2 || matchedRequiredCount * 2 < totalRequired) continue;
    const matchPercentage = Math.round((matchedRequiredCount / totalRequired) * 100);

    // Urgent items get highest priority so users cook expiring food first
    const matchedUrgentProducts = Array.from(matchedUrgentMap.values()).sort(
      (a, b) => a.daysRemaining - b.daysRemaining
    );
    const score =
      matchedUrgentProducts.length * 40 + matchedIngredients.length * 12 + Math.round(matchPercentage / 5);

    suggestions.push({
      id: recipe.id,
      title: recipe.title,
      description: recipe.description,
      category: recipe.category,
      prepMinutes: recipe.prepMinutes,
      cookMinutes: recipe.cookMinutes,
      servings: recipe.servings,
      difficulty: recipe.difficulty,
      instructions: recipe.instructions,
      source: recipe.source === 'AI' ? 'AI' : 'CATALOG',
      score,
      matchPercentage,
      matchedUrgentProducts,
      matchedIngredients,
      missingIngredients,
      ingredients: detailedIngredients,
    });
  }

  return suggestions.sort((a, b) => {
    if (b.matchedUrgentProducts.length !== a.matchedUrgentProducts.length) {
      return b.matchedUrgentProducts.length - a.matchedUrgentProducts.length;
    }
    return b.score - a.score;
  });
}

export async function getRecipeSuggestionsForUser(
  userId: string,
  options: { ingredientNames?: string[]; focusProductId?: string; alertDaysBefore?: number } = {}
): Promise<{
  urgentProducts: PantryItemForMatching[];
  suggestions: RecipeSuggestion[];
  readyToEatReminders: PantryItemForMatching[];
  aiEnabled: boolean;
}> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { alertDaysBefore: true },
  });
  const alertDays = options.alertDaysBefore ?? user?.alertDaysBefore ?? env.expiryAlertDays;

  const activeProducts = await prisma.product.findMany({
    where: { userId, status: 'ACTIVE' },
    orderBy: { expiryDate: 'asc' },
  });

  const now = new Date();
  const pantryItems: PantryItemForMatching[] = activeProducts
    .map((p) => {
      const daysRemaining = getDaysRemaining(p.expiryDate, now);
      return {
        id: p.id,
        name: p.name,
        normalizedName: p.normalizedName,
        category: p.category,
        daysRemaining,
        isUrgent:
          options.focusProductId
            ? p.id === options.focusProductId
            : daysRemaining >= 0 && daysRemaining <= alertDays,
      };
    })
    // Do not suggest expired items by default unless they are today or future
    .filter((p) => p.daysRemaining >= 0);

  const recipes = await prisma.recipe.findMany({
    where: { source: 'CATALOG' },
    include: { ingredients: true },
  });

  const requested = options.ingredientNames?.map(normalizeText);
  const selected = requested?.length
    ? pantryItems.filter(p => requested.includes(normalizeText(p.name)))
    : pantryItems;
  const ranked = rankRecipesAgainstPantry(recipes, selected);

  const filtered = options.focusProductId
    ? ranked.filter((r) => r.matchedUrgentProducts.some((p) => p.id === options.focusProductId))
    : ranked;

  return {
    urgentProducts: pantryItems.filter(p => p.isUrgent && classifyProduct(p.name, p.category) !== 'READY_TO_EAT'),
    readyToEatReminders: pantryItems.filter(p =>
      p.daysRemaining <= alertDays && classifyProduct(p.name, p.category) === 'READY_TO_EAT'
    ),
    suggestions: filtered.slice(0, 12),
    aiEnabled: false,
  };
}
