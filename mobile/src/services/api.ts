import type { PriceLocation } from './priceLocation';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
  BarcodeInfo,
  CartItem,
  CartPrice,
  EntryMethod,
  NotificationItem,
  OcrResult,
  PantrySummary,
  Product,
  ProductStatus,
  RecipeSuggestion,
  User,
} from '../types';

const TOKEN_KEY = 'skt_auth_token';
const API_URL_KEY = 'skt_api_base_url';

const DEFAULT_API_URL =
  process.env.EXPO_PUBLIC_API_URL?.trim() ||
  (Platform.OS === 'android' ? 'http://10.0.2.2:4000' : 'http://localhost:4000');

let memoryToken: string | null = null;
let memoryBaseUrl: string | null = null;

export async function getApiBaseUrl(): Promise<string> {
  if (memoryBaseUrl) return memoryBaseUrl;
  const saved = await AsyncStorage.getItem(API_URL_KEY);
  const resolved = cleanApiUrl(saved ?? '') || cleanApiUrl(DEFAULT_API_URL);
  memoryBaseUrl = resolved;
  return resolved;
}

export async function setApiBaseUrl(url: string): Promise<string> {
  const cleaned = cleanApiUrl(url);
  memoryBaseUrl = cleaned;
  await AsyncStorage.setItem(API_URL_KEY, cleaned);
  return cleaned;
}

export async function getAuthToken(): Promise<string | null> {
  if (memoryToken) return memoryToken;
  memoryToken = await AsyncStorage.getItem(TOKEN_KEY);
  return memoryToken;
}

export async function setAuthToken(token: string | null): Promise<void> {
  memoryToken = token;
  if (token) {
    await AsyncStorage.setItem(TOKEN_KEY, token);
  } else {
    await AsyncStorage.removeItem(TOKEN_KEY);
  }
}

export function cleanApiUrl(value: string) {
  return value.trim().replace(/[\s/]+$/, '');
}

export class ApiError extends Error {
  constructor(message: string, readonly errorCode: string) {
    super(message);
  }
}

class ConnectionError extends Error {
  get errorCode() { return this.timedOut ? 'API_TIMEOUT' : 'API_NETWORK'; }
  constructor(readonly timedOut: boolean) {
    super('Sunucuya ulaşılamadı. Sunucu adresini ve internet bağlantını kontrol et.');
  }
}

async function fetchJson(url: string, options: RequestInit = {}, timeoutMs = 12_000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const data = await response.json().catch(error => {
      if (controller.signal.aborted) throw error;
      throw new ApiError('Sunucu yanıtı okunamadı.', 'PARSE_ERROR');
    });
    return { response, data };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ConnectionError(controller.signal.aborted ||
      (error instanceof Error && /timed?\s*out/i.test(error.message)));
  } finally {
    clearTimeout(timer);
  }
}

export async function testConnection(address: string): Promise<string> {
  try {
    const { response, data } = await fetchJson(cleanApiUrl(address) + '/health');
    return response.ok && data?.status === 'ok'
      ? 'Çalışıyor. Sunucuya erişildi.'
      : 'Ulaşılamıyor. Beklenen sağlık yanıtı alınamadı.';
  } catch (error) {
    return error instanceof ConnectionError && error.timedOut
      ? 'Zaman aşımı. Sunucu zamanında yanıt vermedi.'
      : 'Ulaşılamıyor. Sunucu adresini ve internet bağlantını kontrol et.';
  }
}

async function request<T>(path: string, options: RequestInit = {}, timeoutMs?: number): Promise<T> {
  const [baseUrl, token] = await Promise.all([getApiBaseUrl(), getAuthToken()]);
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };

  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const { response, data } = await fetchJson(`${baseUrl}${path}`, {
    ...options,
    headers,
  }, timeoutMs);


  if (!response.ok) {
    throw new ApiError(data?.error || 'Sunucu hatası (' + response.status + ')', data?.errorCode || 'API_ERROR');
  }

  return data as T;
}

export const api = {
  async health(): Promise<{ status: string }> {
    return request('/health');
  },

  async register(name: string, email: string, password: string): Promise<{ token: string; user: User }> {
    const res = await request<{ token: string; user: User }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
    await setAuthToken(res.token);
    return res;
  },

  async login(email: string, password: string): Promise<{ token: string; user: User }> {
    const res = await request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    await setAuthToken(res.token);
    return res;
  },

  async logout(): Promise<void> {
    await setAuthToken(null);
  },

  async getMe(): Promise<{ user: User }> {
    return request('/api/auth/me');
  },

  async updateSettings(payload: {
    name?: string;
    alertDaysBefore?: number;
    pushToken?: string | null;
  }): Promise<{ user: User }> {
    return request('/api/auth/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async getProducts(params?: {
    status?: ProductStatus | 'ALL';
    filter?: 'urgent' | 'expired' | 'all';
    search?: string;
  }): Promise<{ products: Product[]; alertDaysBefore: number }> {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.filter) query.set('filter', params.filter);
    if (params?.search) query.set('search', params.search);
    const qs = query.toString();
    return request(`/api/products${qs ? `?${qs}` : ''}`);
  },

  async getCartPrice(itemId: string, location: PriceLocation | undefined, marketfiyatiId?: string): Promise<CartPrice> {
    if (marketfiyatiId) {
      return request('/api/cart/' + itemId + '/match', {
        method: 'POST', body: JSON.stringify({ ...location, marketfiyatiId }),
      }, 25000);
    }
    const data = await request<{ prices: CartPrice[] }>('/api/cart/prices?itemId=' + encodeURIComponent(itemId), {
      method: 'POST', body: JSON.stringify(location ?? {}),
    }, 25000);
    return data.prices[0];
  },

  getCart() {
    return request<{ items: CartItem[]; serverLocation: boolean }>('/api/cart');
  },

  addToCart(input: Pick<CartItem, 'name' | 'barcode' | 'brand'>) {
    return request<{ item: CartItem }>('/api/cart', { method: 'POST', body: JSON.stringify(input) });
  },

  finishProduct(id: string) {
    return request<{ item: CartItem }>('/api/products/' + id + '/finish', { method: 'POST' });
  },

  updateCartItem(id: string, changes: Partial<Pick<CartItem, 'checked' | 'quantity'>>) {
    return request('/api/cart/' + id, { method: 'PATCH', body: JSON.stringify(changes) });
  },

  deleteCartItem(id: string) {
    return request('/api/cart/' + id, { method: 'DELETE' });
  },

  clearCheckedCartItems() {
    return request('/api/cart/checked', { method: 'DELETE' });
  },

  async getSummary(): Promise<PantrySummary> {
    return request('/api/products/summary');
  },

  async createProduct(payload: {
    name: string;
    brand?: string | null;
    barcode?: string | null;
    category: string;
    quantity: number;
    unit: string;
    expiryDate: string;
    entryMethod: EntryMethod;
    ocrRawText?: string | null;
    notes?: string | null;
    localNotificationId?: string | null;
  }): Promise<{ product: Product }> {
    return request('/api/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async updateProduct(
    id: string,
    payload: Partial<{
      name: string;
      brand: string | null;
      barcode: string | null;
      category: string;
      quantity: number;
      unit: string;
      expiryDate: string;
      notes: string | null;
      status: ProductStatus;
      localNotificationId: string | null;
    }>
  ): Promise<{ product: Product }> {
    return request(`/api/products/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async deleteProduct(id: string): Promise<{ deleted: boolean }> {
    return request(`/api/products/${id}`, { method: 'DELETE' });
  },

  async lookupBarcode(code: string): Promise<BarcodeInfo> {
    return request(`/api/products/barcode/${encodeURIComponent(code)}`);
  },

  async scanExpiryImage(imageUri: string): Promise<OcrResult> {
    const [baseUrl, token] = await Promise.all([getApiBaseUrl(), getAuthToken()]);
    const formData = new FormData();
    const rawFilename = imageUri.split('/').pop() || 'skt-photo.jpg';
    const filename = rawFilename.split('?')[0] || 'skt-photo.jpg';
    const match = /\.(\w+)$/.exec(filename);
    const ext = match?.[1]?.toLowerCase();
    const mimeType = ext ? `image/${ext === 'jpg' ? 'jpeg' : ext}` : 'image/jpeg';

    formData.append('image', {
      uri: imageUri,
      name: filename,
      type: mimeType,
    } as unknown as Blob);

    return new Promise<OcrResult>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${baseUrl}/api/products/ocr-image`);
      xhr.timeout = 30000;

      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }
      // Content-Type başlığı elle ayarlanmaz; multipart/form-data boundary otomatik eklenir.

      xhr.onload = () => {
        let data: Record<string, unknown> = {};
        try {
          data = xhr.responseText ? JSON.parse(xhr.responseText) : {};
        } catch {
          data = {};
        }

        if (xhr.status >= 200 && xhr.status < 300) {
          console.log('[MOBILE][OCR] Özet:', {
            provider: data.provider ?? null,
            bestDate: data.bestDate ?? null,
            confidence: data.confidence ?? null,
          });
          resolve(data as unknown as OcrResult);
        } else {
          console.warn('[MOBILE][OCR] HTTP hatası:', { status: xhr.status });
          reject(new Error('Şu an tarih okunamadı, lütfen tarihi elle girin'));
        }
      };

      xhr.onerror = () => {
        console.warn('[MOBILE][OCR] Ağ hatası.');
        reject(new Error('Şu an tarih okunamadı, lütfen tarihi elle girin'));
      };

      xhr.ontimeout = () => {
        console.warn('[MOBILE][OCR] İstek zaman aşımına uğradı.');
        reject(new Error('Şu an tarih okunamadı, lütfen tarihi elle girin'));
      };

      xhr.send(formData);
    });
  },

  async parseOcrText(rawText: string): Promise<OcrResult> {
    return request('/api/products/parse-ocr', {
      method: 'POST',
      body: JSON.stringify({ rawText }),
    });
  },

  async getRecipeSuggestions(productId?: string): Promise<{
    urgentProducts: Array<{ id: string; name: string; daysRemaining: number }>;
    suggestions: RecipeSuggestion[];
    readyToEatReminders: Array<{ id: string; name: string; daysRemaining: number }>;
    aiEnabled: boolean;
  }> {
    const qs = productId ? `?productId=${encodeURIComponent(productId)}` : '';
    return request(`/api/recipes/suggestions${qs}`);
  },

  async getNotifications(): Promise<{ notifications: NotificationItem[] }> {
    return request('/api/notifications');
  },

  async checkExpiringNow(): Promise<{
    notificationsCreated: number;
    pushSent: number;
  }> {
    return request('/api/notifications/check-expiring', { method: 'POST' });
  },

  async markAllNotificationsRead(): Promise<void> {
    await request('/api/notifications/read-all', { method: 'PATCH' });
  },
};
