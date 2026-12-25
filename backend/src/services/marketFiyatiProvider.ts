import type { PriceErrorCode } from './priceErrors';
import { z } from 'zod';
import { normalizeText } from '../utils/normalize';

export type PriceInput = {
  name: string;
  brand?: string | null;
  weight?: string | null;
  marketfiyatiId?: string;
};
export type MatchedProduct = { id: string; title: string; brand: string | null; weight: string | null };
export type Offer = {
  market: string; price: number; unitPrice: string | null; depotName: string | null;
  indexTime: string | null; discount: boolean; distanceMeters?: number | null;
};
export type PriceResult = {
  status: 'OK' | 'NOT_FOUND' | 'AMBIGUOUS' | 'ERROR';
  matchedProduct: MatchedProduct | null;
  offers: Offer[];
  candidates?: MatchedProduct[];
  errorCode?: PriceErrorCode;
};
export interface PriceProvider {
  getPrices(input: PriceInput): Promise<PriceResult>;
}

const nullableText = z.string().nullish();
const depot = z.object({
  depotId: nullableText,
  marketAdi: z.string().trim().min(1), price: z.number().finite().positive(),
  unitPrice: nullableText, depotName: nullableText, indexTime: nullableText,
  discount: z.boolean().nullish(),
});
const product = z.object({
  id: z.string().trim().min(1), title: z.string().trim().min(1), brand: nullableText,
  refinedVolumeOrWeight: nullableText, productDepotInfoList: z.array(z.unknown()).nullish(),
});
type Row = z.infer<typeof product>;
const responseSchema = z.object({ content: z.array(product) });
const weightPattern = /(\d+(?:[.,]\d+)?)\s*(kilogram|kg|gram|gr|g|litre|lt|l|ml|cl|adet)\b/i;

function size(value: string) {
  const match = value.match(weightPattern);
  if (!match) return null;
  const unit = match[2].toLowerCase();
  const factor = ['kg', 'kilogram', 'litre', 'lt', 'l'].includes(unit) ? 1000 : unit === 'cl' ? 10 : 1;
  const kind = unit === 'adet' ? unit : unit.includes('l') && unit !== 'kilogram' ? 'ml' : 'g';
  return Number(match[1].replace(',', '.')) * factor + kind;
}

function describe(row: Row): MatchedProduct {
  return {
    id: row.id, title: row.title, brand: row.brand ?? null,
    weight: row.refinedVolumeOrWeight || row.title.match(weightPattern)?.[0] || null,
  };
}

function matches(input: PriceInput, row: Row) {
  const brand = normalizeText(input.brand ?? '');
  const candidate = describe(row);
  const label = normalizeText(row.title + ' ' + (row.brand ?? '')).split(' ');
  if (brand && (row.brand ? normalizeText(row.brand) !== brand :
    !brand.split(' ').every(word => label.includes(word)))) return false;
  const expected = size(input.weight || input.name);
  if (expected && expected !== size(candidate.weight ?? '')) return false;
  const words = normalizeText(input.name.replace(weightPattern, '')).split(' ').filter(Boolean);
  return words.length > 0 && words.every(word => label.includes(word));
}

export function cheapestBranches(rows: unknown[], stores?: ReadonlyMap<string, NearbyBranch>): Offer[] {
  const best = new Map<string, Offer>();
  for (const raw of rows) {
    const parsed = depot.safeParse(raw);
    if (!parsed.success) continue;
    const d = parsed.data;
    const key = normalizeText(d.marketAdi);
    if (!key || (best.get(key)?.price ?? Infinity) <= d.price) continue;
    const branch = d.depotId ? stores?.get(d.depotId) : undefined;
    best.set(key, {
      market: d.marketAdi, price: d.price, unitPrice: d.unitPrice ?? null,
      depotName: d.depotName || branch?.sellerName || null, distanceMeters: branch?.distance ?? null,
      indexTime: d.indexTime ?? null, discount: d.discount ?? false,
    });
  }
  return [...best.values()].sort((a, b) => a.price - b.price);
}

export function emptyPrice(status: 'NOT_FOUND' | 'ERROR', errorCode?: PriceErrorCode): PriceResult {
  return { status, errorCode, matchedProduct: null, offers: [] };
}

export type Location = { latitude: number; longitude: number; depots: string[] };
type Transport = (method: 'nearest' | 'search' | 'searchByIdentity', body: object) => Promise<unknown>;

// Serialize requests across carts, with a cooldown after upstream failures.
class ProviderFailure extends Error {
  constructor(readonly code: PriceErrorCode, readonly httpStatus?: number) {
    super(code);
  }
}

let queue = Promise.resolve();
let nextRequest = 0;
let pausedUntil = 0;
const request: Transport = (method, body) => {
  const task = queue.then(async () => {
    if (Date.now() < pausedUntil) throw new ProviderFailure('PROVIDER_PAUSED');
    const delay = nextRequest - Date.now();
    if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
    try {
      const response = await fetch('https://api.marketfiyati.org.tr/api/v2/' + method, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(7500),
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        throw new ProviderFailure('PROVIDER_HTTP_ERROR', response.status);
      }
      return await response.json();
    } catch (err) {
      pausedUntil = Date.now() + 60_000;
      throw err;
    } finally {
      nextRequest = Date.now() + 1000;
    }
  });
  queue = task.then(() => undefined, () => undefined);
  return task;
};

export type Coordinates = { latitude: number; longitude: number };
export const radiusKm = 10;
const nearestSchema = z.array(z.object({
  id: z.string().trim().min(1),
  marketName: nullableText,
  sellerName: nullableText,
  distance: z.number().finite().nonnegative().nullish().catch(null),
}));
type NearbyBranch = z.infer<typeof nearestSchema>[number];
const nearby = new Map<string, { expires: number; result: Promise<Map<string, NearbyBranch>> }>();

export function nearbyDepots(point: Coordinates, post: Transport = request): Promise<Map<string, NearbyBranch>> {
  const key = JSON.stringify(point);
  const now = Date.now();
  const cached = nearby.get(key);
  if (cached && cached.expires > now) return cached.result;
  for (const [id, entry] of nearby) if (entry.expires <= now) nearby.delete(id);
  const result = post('nearest', {
    latitude: point.latitude, longitude: point.longitude, distance: radiusKm,
  }).then(raw =>
    new Map(nearestSchema.parse(raw).map(branch => [branch.id, branch]))
  ).catch(error => {
    nearby.delete(key);
    throw error;
  });
  nearby.set(key, { result, expires: now + 15 * 60_000 });
  return result;
}

export class MarketFiyatiProvider implements PriceProvider {
  constructor(private location: Location | Coordinates, private post: Transport = request) {}

  async getPrices(input: PriceInput): Promise<PriceResult> {
    let step = 'nearest';
    try {
      const stores = 'depots' in this.location ? undefined : await nearbyDepots(this.location, this.post);
      const depots = 'depots' in this.location ? this.location.depots : Array.from(stores?.keys() ?? []);
      if (!('depots' in this.location) && !depots.length) {
        console.info('[Prices] nearest NO_BRANCHES');
        return emptyPrice('NOT_FOUND', 'NO_BRANCHES');
      }
      const id = input.marketfiyatiId;
      const brand = input.brand?.trim();
      const keywords = [
        brand && !normalizeText(input.name).includes(normalizeText(brand)) ? brand : '',
        input.name.trim(), !size(input.name) ? input.weight : '',
      ].filter(Boolean).join(' ');
      const body = {
        ...this.location, depots, pages: 0, distance: radiusKm,
        ...(id ? { identity: id, identityType: 'id', size: 1 } : { keywords, size: 20 }),
      };
      const method = id ? 'searchByIdentity' : 'search';
      step = method;
      const raw = await this.post(method, body);
      if (raw && typeof raw === 'object' && 'numberOfFound' in raw && raw.numberOfFound === 0 &&
          (!('content' in raw) || raw.content == null)) return emptyPrice('NOT_FOUND');
      const rows = responseSchema.parse(raw).content.filter(row =>
        id ? row.id === id : matches(input, row)
      );
      step = method + '/match';
      const choices = [...new Map(rows.map(row => [row.id, describe(row)])).values()];
      if (!choices.length) return emptyPrice('NOT_FOUND');
      if (choices.length > 1) return {
        status: 'AMBIGUOUS', matchedProduct: null, offers: [], candidates: choices.slice(0, 5),
      };
      const allowed = new Set(depots);
      const branches = rows.flatMap(row => row.productDepotInfoList ?? []).filter(branch =>
        !allowed.size || (branch && typeof branch === 'object' && 'depotId' in branch &&
          typeof branch.depotId === 'string' && allowed.has(branch.depotId))
      );
      const offers = cheapestBranches(branches, stores);
      if (!offers.length && branches.length) throw new ProviderFailure('PARSE_ERROR');
      return { status: offers.length ? 'OK' : 'NOT_FOUND', matchedProduct: choices[0], offers };
    } catch (error) {
      const code = error instanceof ProviderFailure ? error.code
        : error instanceof z.ZodError || error instanceof SyntaxError ? 'PARSE_ERROR'
        : error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name)
          ? 'PROVIDER_TIMEOUT' : 'PROVIDER_NETWORK';
      const status = error instanceof ProviderFailure && error.httpStatus ? 'HTTP ' + error.httpStatus : '';
      console.warn('[Prices]', step, code, status);
      return emptyPrice('ERROR', code);
    }
  }
}
