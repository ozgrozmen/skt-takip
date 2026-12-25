import { prisma } from '../config/prisma';

export interface BarcodeProductInfo {
  barcode: string;
  found: boolean;
  name: string;
  brand: string | null;
  category: string;
  imageUrl: string | null;
  source: string;
}

function mapOpenFoodFactsCategory(categories?: string): string {
  if (!categories) return 'Diğer';
  const lower = categories.toLowerCase();
  if (lower.includes('dairy') || lower.includes('milk') || lower.includes('cheese') || lower.includes('yogurt') || lower.includes('süt')) {
    return 'Süt & Kahvaltılık';
  }
  if (lower.includes('meat') || lower.includes('poultry') || lower.includes('chicken') || lower.includes('beef') || lower.includes('et')) {
    return 'Et & Tavuk';
  }
  if (lower.includes('vegetable') || lower.includes('fruit') || lower.includes('sebze') || lower.includes('meyve')) {
    return 'Meyve & Sebze';
  }
  if (lower.includes('bread') || lower.includes('bakery') || lower.includes('ekmek')) {
    return 'Fırın & Unlu';
  }
  if (lower.includes('beverage') || lower.includes('drink') || lower.includes('juice') || lower.includes('içecek')) {
    return 'İçecek';
  }
  if (lower.includes('snack') || lower.includes('sweet') || lower.includes('chocolate') || lower.includes('atıştırmalık')) {
    return 'Atıştırmalık';
  }
  return 'Temel Gıda';
}

/**
 * Looks up a barcode in PostgreSQL BarcodeCache first, then Open Food Facts API.
 */
export async function lookupBarcode(barcode: string): Promise<BarcodeProductInfo> {
  const cleanBarcode = barcode.replace(/\D/g, '');
  if (!cleanBarcode) {
    return {
      barcode,
      found: false,
      name: '',
      brand: null,
      category: 'Diğer',
      imageUrl: null,
      source: 'NONE',
    };
  }

  const cached = await prisma.barcodeCache.findUnique({
    where: { barcode: cleanBarcode },
  });

  if (cached) {
    return {
      barcode: cleanBarcode,
      found: true,
      name: cached.name,
      brand: cached.brand,
      category: cached.category || 'Diğer',
      imageUrl: cached.imageUrl,
      source: 'CACHE',
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(cleanBarcode)}.json`,
      {
        signal: controller.signal,
        headers: { 'User-Agent': 'SktTakipApp/1.0' },
      }
    );
    clearTimeout(timer);

    if (!response.ok) {
      throw new Error(`OpenFoodFacts HTTP ${response.status}`);
    }

    const data = (await response.json()) as {
      status?: number;
      product?: {
        product_name_tr?: string;
        product_name?: string;
        brands?: string;
        categories?: string;
        image_front_small_url?: string;
        image_url?: string;
      };
    };

    if (data.status === 1 && data.product) {
      const name =
        data.product.product_name_tr?.trim() ||
        data.product.product_name?.trim() ||
        `Ürün (${cleanBarcode})`;
      const brand = data.product.brands?.split(',')[0]?.trim() || null;
      const category = mapOpenFoodFactsCategory(data.product.categories);
      const imageUrl = data.product.image_front_small_url || data.product.image_url || null;

      await prisma.barcodeCache.upsert({
        where: { barcode: cleanBarcode },
        update: { name, brand, category, imageUrl },
        create: {
          barcode: cleanBarcode,
          name,
          brand,
          category,
          imageUrl,
          source: 'OPEN_FOOD_FACTS',
        },
      });

      return {
        barcode: cleanBarcode,
        found: true,
        name,
        brand,
        category,
        imageUrl,
        source: 'OPEN_FOOD_FACTS',
      };
    }
  } catch {
    // Network timeout or unavailable - fall through to manual entry
  }

  return {
    barcode: cleanBarcode,
    found: false,
    name: '',
    brand: null,
    category: 'Diğer',
    imageUrl: null,
    source: 'NOT_FOUND',
  };
}
