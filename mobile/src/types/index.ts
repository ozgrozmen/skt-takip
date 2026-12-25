export type UrgencyLevel = 'EXPIRED' | 'URGENT' | 'SOON' | 'FRESH';
export type EntryMethod = 'MANUAL' | 'OCR' | 'BARCODE' | 'HYBRID';
export type ProductStatus = 'ACTIVE' | 'CONSUMED' | 'DISCARDED';

export interface User {
  id: string;
  email: string;
  name: string;
  alertDaysBefore: number;
  pushToken?: string | null;
}

export interface Product {
  id: string;
  name: string;
  brand: string | null;
  barcode: string | null;
  category: string;
  quantity: number;
  unit: string;
  expiryDate: string;
  expiryDateIso: string;
  daysRemaining: number;
  urgency: UrgencyLevel;
  entryMethod: EntryMethod;
  ocrRawText: string | null;
  imageUrl: string | null;
  notes: string | null;
  status: ProductStatus;
  localNotificationId: string | null;
}

export interface PantrySummary {
  totalActive: number;
  expiringSoonCount: number;
  expiredCount: number;
  freshCount: number;
  consumedCount: number;
  unreadNotifications: number;
  alertDaysBefore: number;
}

export interface OcrCandidate {
  isoDate: string;
  matchedText: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  reason: string;
}

export interface OcrResult {
  rawText: string;
  candidates: OcrCandidate[];
  bestDate: string | null;
  detectedProductName?: string | null;
  detectedBrand?: string | null;
  detectedCategory?: string | null;
  confidence?: number;
  provider?: 'GEMINI' | 'AI_VISION' | 'MANUAL' | 'HYBRID';
}

export interface BarcodeInfo {
  barcode: string;
  found: boolean;
  name: string;
  brand: string | null;
  category: string;
  imageUrl: string | null;
  source: string;
}

export interface RecipeIngredientView {
  name: string;
  amount: string | null;
  isOptional: boolean;
  inPantry: boolean;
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
  ingredients: RecipeIngredientView[];
}

export interface NotificationItem {
  id: string;
  productId: string | null;
  type: string;
  title: string;
  body: string;
  isRead: boolean;
  sentAt: string;
}

export interface CartItem {
  id: string;
  name: string;
  brand: string | null;
  barcode: string | null;
  quantity: number;
  checked: boolean;
  sourceProductId: string | null;
  createdAt: string;
}

export interface PriceProduct {
  id: string;
  title: string;
  brand: string | null;
  weight: string | null;
}

export interface CartPrice {
  errorCode?: string;
  warningCode?: 'DB_ERROR';
  itemId: string;
  status: 'OK' | 'NOT_FOUND' | 'AMBIGUOUS' | 'ERROR';
  matchedProduct: PriceProduct | null;
  candidates?: PriceProduct[];
  fetchedAt: string | null;
  offers: Array<{
    market: string;
    price: number;
    unitPrice: string | null;
    depotName: string | null;
    distanceMeters?: number | null;
    indexTime: string | null;
    discount: boolean;
  }>;
}
