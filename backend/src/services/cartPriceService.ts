import { logPriceDbError } from './priceErrors';
import { createHash } from 'node:crypto';
import type { CartItem } from '@prisma/client';
import { prisma } from '../config/prisma';
import {
  Coordinates, radiusKm, emptyPrice, MarketFiyatiProvider, MatchedProduct, Offer, PriceProvider, PriceResult,
} from './marketFiyatiProvider';

export function priceRegion(point: Coordinates) {
  const location = {
    latitude: Number(point.latitude.toFixed(3)),
    longitude: Number(point.longitude.toFixed(3)),
  };
  const key = createHash('sha256').update(JSON.stringify([location, radiusKm])).digest('hex');
  return { key, location: point };
}

const ttl = 12 * 60 * 60 * 1000;
type Quote = PriceResult & { fetchedAt: string | null; warningCode?: 'DB_ERROR' };
const pending = new Map<string, { ids: string[]; expires: number }>();
const inFlight = new Map<string, Promise<Quote>>();

export async function resolvePrice(
  item: CartItem, source: PriceProvider, region: string, selection?: string,
): Promise<Quote> {
  // A missing optional table must not turn a live offer into an error.
  const missing = new Set<string>();
  async function storage<T>(table: 'BarcodeMatch' | 'PriceCache', action: string, run: () => Promise<T>) {
    if (missing.has(table)) return null;
    try {
      return await run();
    } catch (error) {
      const code = logPriceDbError(table + '.' + action, error);
      if (code !== 'P2021') throw error;
      missing.add(table);
      return null;
    }
  }
  const warning = () => missing.size ? 'DB_ERROR' as const : undefined;
  // Without a barcode the link is scoped to this cart row only.
  const key = { userId: item.userId, barcode: item.barcode || 'cart:' + item.id };
  const where = { userId_barcode: key };
  const link = selection ? null : await storage('BarcodeMatch', 'findUnique', () => prisma.barcodeMatch.findUnique({ where }));
  const marketfiyatiId = selection ?? link?.marketfiyatiId;
  const remember = async (product: MatchedProduct) => {
    const data = { marketfiyatiId: product.id, title: product.title };
    await storage('BarcodeMatch', 'upsert', () => prisma.barcodeMatch.upsert({ where, create: { ...key, ...data }, update: data }));
  };
  if (marketfiyatiId) {
    const cache = await storage('PriceCache', 'findUnique', () => prisma.priceCache.findUnique({
      where: { marketfiyatiId_locationKey: { marketfiyatiId, locationKey: region } },
    }));
    if (cache && Date.now() - cache.fetchedAt.getTime() < ttl) {
      const matchedProduct = cache.productJson as MatchedProduct;
      if (selection) await remember(matchedProduct);
      return {
        status: 'OK', matchedProduct, offers: cache.offersJson as Offer[],
        fetchedAt: cache.fetchedAt.toISOString(), warningCode: warning(),
      };
    }
  }
  const result = await source.getPrices({ name: item.name, brand: item.brand, marketfiyatiId });
  if (result.candidates) {
    const now = Date.now();
    for (const [id, entry] of pending) if (entry.expires <= now) pending.delete(id);
    pending.set(item.id, { ids: result.candidates.map(c => c.id), expires: now + 15 * 60_000 });
  }
  const product = result.matchedProduct;
  if (!product) return { ...result, fetchedAt: null };
  if (!link) await remember(product);
  if (result.status !== 'OK') return { ...result, fetchedAt: null };

  const identity = { marketfiyatiId: product.id, locationKey: region };
  const data = { productJson: product, offersJson: result.offers, fetchedAt: new Date() };
  await storage('PriceCache', 'upsert', () => prisma.priceCache.upsert({
    where: { marketfiyatiId_locationKey: identity }, create: { ...identity, ...data }, update: data,
  }));
  pending.delete(item.id);
  return { ...result, fetchedAt: data.fetchedAt.toISOString(), warningCode: warning() };
}

export async function cartPrice(item: CartItem, point: Coordinates, selection?: string): Promise<Quote> {
  const failure = { ...emptyPrice('ERROR', 'DB_ERROR'), fetchedAt: null };
  const { key: locationKey, location } = priceRegion(point);
  const provider = new MarketFiyatiProvider(location);
  if (selection) {
    const choices = pending.get(item.id);
    if (!choices || choices.expires <= Date.now() || !choices.ids.includes(selection)) {
      console.warn('[Prices] match SELECTION_EXPIRED');
      return { ...failure, errorCode: 'SELECTION_EXPIRED' };
    }
  }
  const key = JSON.stringify([item.userId, item.id, locationKey, selection]);
  const existing = inFlight.get(key);
  if (existing) return existing;
  const task = resolvePrice(item, provider, locationKey, selection)
    .catch(() => failure).finally(() => inFlight.delete(key));
  inFlight.set(key, task);
  return task;
}
