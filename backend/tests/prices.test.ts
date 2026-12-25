import assert from 'node:assert/strict';
import test from 'node:test';
import type { CartItem } from '@prisma/client';
import { prisma } from '../src/config/prisma';
import { MarketFiyatiProvider, PriceInput, radiusKm } from '../src/services/marketFiyatiProvider';
import { priceRegion, resolvePrice } from '../src/services/cartPriceService';

const region = { latitude: 0, longitude: 0, depots: [] };
const input: PriceInput = { name: 'Yulaf 0,75 kg', brand: 'Örnekçe' };
const product = {
  id: 'mock-oats', brand: 'ORNEKCE', title: 'Örnekçe Yulaf',
  refinedVolumeOrWeight: '750 g',
  productDepotInfoList: [
    { marketAdi: 'Kurgusal', price: 71, depotName: 'Kuzey' },
    { marketAdi: 'Hayali', price: 65 },
    { marketAdi: 'Kurgusal', price: 60, depotName: 'Güney', discount: true, unitPrice: '80 ₺/kg' },
  ],
};
const mock = (content: unknown[]) => new MarketFiyatiProvider(region, async () => ({ content }));

test('brand and equivalent pack size select a single product and cheapest branch per chain', async () => {
  const result = await mock([
    product, { ...product, id: 'other', brand: 'Farklı' },
    { ...product, id: 'small', refinedVolumeOrWeight: '75 g' },
  ]).getPrices(input);
  assert.equal(result.status, 'OK');
  assert.equal(result.matchedProduct?.id, product.id);
  assert.deepEqual(result.offers.map(o => o.price), [60, 65]);
  assert.equal(result.offers[0].depotName, 'Güney');
  assert.equal(result.offers[0].discount, true);
});

test('one chain is valid, ambiguous choices capped, no invented prices', async () => {
  const single = await mock([{ ...product, productDepotInfoList: product.productDepotInfoList.slice(0, 1) }]).getPrices(input);
  assert.equal(single.status, 'OK');
  assert.equal(single.offers.length, 1);
  const ambiguous = await mock(Array.from({length: 8}, (_, i) => ({ ...product, id: 'test' + i }))).getPrices(input);
  assert.equal(ambiguous.status, 'AMBIGUOUS');
  assert.equal(ambiguous.candidates?.length, 5);
  assert.deepEqual(ambiguous.offers, []);
  assert.equal((await mock([product]).getPrices({ ...input, weight: '750 ml' })).status, 'NOT_FOUND');
  assert.equal((await mock([]).getPrices(input)).status, 'NOT_FOUND');
  assert.equal((await mock([{ ...product, productDepotInfoList: [] }]).getPrices(input)).status, 'NOT_FOUND');
});

test('upstream errors are not retried', async () => {
  let calls = 0;
  const source = new MarketFiyatiProvider(region, async () => { calls++; throw Error('offline'); });
  assert.equal((await source.getPrices(input)).status, 'ERROR');
  assert.equal(calls, 1);
});

test('automatic mapping, 12 hour cache, region isolation and identity refresh', async t => {
  const methods: string[] = [];
  const source = new MarketFiyatiProvider(region, async (method, body) => {
    methods.push(method);
    if (method === 'searchByIdentity') assert.equal(Reflect.get(body, 'identity'), product.id);
    return { content: [product] };
  });
  const item = { ...input, barcode: 'test-only', userId: 'user', id: 'row' } as CartItem;
  function fakeTable(table: object) {
    const data = new Map<string, { fetchedAt: Date }>();
    const find = Reflect.get(table, 'findUnique');
    const save = Reflect.get(table, 'upsert');
    Reflect.set(table, 'findUnique', ({where}: {where: object}) => data.get(JSON.stringify(where)));
    Reflect.set(table, 'upsert', ({where, create}: {where: object; create: {fetchedAt: Date}}) =>
      data.set(JSON.stringify(where), create));
    t.after(() => {
      Reflect.set(table, 'findUnique', find);
      Reflect.set(table, 'upsert', save);
    });
    return data;
  }
  fakeTable(prisma.barcodeMatch);
  const cache = fakeTable(prisma.priceCache);
  await resolvePrice(item, source, 'region-a');
  const cached = await resolvePrice(item, source, 'region-a');
  assert.equal(cached.offers[0].price, 60);
  assert.deepEqual(methods, ['search']);
  for (const value of cache.values()) value.fetchedAt = new Date(Date.now() - 12 * 3600000);
  await resolvePrice(item, source, 'region-a');
  await resolvePrice(item, source, 'region-b');
  assert.deepEqual(methods, ['search', 'searchByIdentity', 'searchByIdentity']);
});

test('nearby branches follow the current location and exclude foreign offers', async () => {
  const a = priceRegion({ latitude: 1.11111, longitude: 2.22222 });
  const b = priceRegion({ latitude: 3.33333, longitude: 4.44444 });
  assert.notEqual(a.key, b.key);
  assert.equal(a.key, priceRegion({ latitude: 1.11112, longitude: 2.22223 }).key);
  const methods: string[] = [];
  const source = new MarketFiyatiProvider(a.location, async (method, body) => {
    methods.push(method);
    assert.equal(Reflect.get(body, 'latitude'), a.location.latitude);
    assert.equal(Reflect.get(body, 'distance'), radiusKm);
    if (method === 'nearest') {
      assert.deepEqual(Object.keys(body).sort(), ['distance', 'latitude', 'longitude']);
      return [
        { id: 'here', marketName: 'Yerel', sellerName: 'Şube', distance: 825 },
        { id: 'here', marketName: 'Yerel', sellerName: 'Şube', distance: 825 },
      ];
    }
    assert.deepEqual(Reflect.get(body, 'depots'), ['here']);
    return { content: [{ ...product, productDepotInfoList: [
      { depotId: 'elsewhere', price: 1, marketAdi: 'Dışarı' },
      { depotId: 'here', price: 2, marketAdi: 'Yerel' },
    ] }] };
  });
  const result = await source.getPrices(input);
  assert.deepEqual(result.offers.map(o => o.market), ['Yerel']);
  assert.equal(result.offers[0].distanceMeters, 825);
  assert.equal(result.offers[0].depotName, 'Şube');
  await source.getPrices({ ...input, marketfiyatiId: product.id });
  assert.deepEqual(methods, ['nearest', 'search', 'searchByIdentity']);
});

test('no nearby branches stops search and no default region is used on failure', async () => {
  const empty = new MarketFiyatiProvider({ latitude: 6, longitude: 7 }, async method => {
    assert.equal(method, 'nearest');
    return [];
  });
  const unavailableRegion = await empty.getPrices(input);
  assert.equal(unavailableRegion.status, 'NOT_FOUND');
  assert.equal(unavailableRegion.errorCode, 'NO_BRANCHES');
  const unavailable = new MarketFiyatiProvider({ latitude: 8, longitude: 9 }, async () => {
    throw Error('unavailable');
  });
  assert.equal((await unavailable.getPrices(input)).status, 'ERROR');
});

test('a missing price table does not hide a live offer or expose error details', async t => {
  const missing = async () => { throw Object.assign(new Error('private-detail'), { code: 'P2021' }); };
  for (const [table, method] of [
    [prisma.barcodeMatch, 'findUnique'], [prisma.priceCache, 'upsert'], [prisma.barcodeMatch, 'upsert'],
  ] as const) {
    const original = Reflect.get(table, method);
    Reflect.set(table, method, missing);
    t.after(() => { Reflect.set(table, method, original); });
  }
  const warn = t.mock.method(console, 'warn', () => {});
  const item = { ...input, barcode: 'mock-only', userId: 'test', id: 'test' } as CartItem;
  const result = await resolvePrice(item, mock([product]), 'test-region');
  assert.equal(result.status, 'OK');
  assert.equal(result.warningCode, 'DB_ERROR');
  assert.equal(result.offers.length, 2);
  const messages = JSON.stringify(warn.mock.calls.map(call => call.arguments));
  assert.match(messages, /BarcodeMatch.findUnique/);
  assert.match(messages, /PriceCache.upsert/);
  assert.match(messages, /P2021/);
  assert.doesNotMatch(messages + JSON.stringify(result), /private-detail/);
});

test('brand accents and Turkish case normalize without ignoring pack size', async () => {
  const source = mock([{ ...product, brand: 'Cafe Isik', title: 'Cafe Isik Yulaf' }]);
  assert.equal((await source.getPrices({ ...input, brand: 'Café Işık' })).status, 'OK');
  assert.equal((await source.getPrices({ ...input, brand: 'Café Işık', weight: '75 g' })).status, 'NOT_FOUND');
});

test('empty catalog, malformed data and timeout stay distinct', async () => {
  const empty = new MarketFiyatiProvider(region, async () => ({ numberOfFound: 0, content: null }));
  assert.equal((await empty.getPrices(input)).status, 'NOT_FOUND');
  const broken = new MarketFiyatiProvider(region, async () => ({}));
  assert.equal((await broken.getPrices(input)).errorCode, 'PARSE_ERROR');
  const timeout = new MarketFiyatiProvider(region, async () => {
    throw Object.assign(new Error(), { name: 'TimeoutError' });
  });
  assert.equal((await timeout.getPrices(input)).errorCode, 'PROVIDER_TIMEOUT');
});
