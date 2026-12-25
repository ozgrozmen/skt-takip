import { logPriceDbError } from '../services/priceErrors';
import { env } from '../config/env';
import { cartPrice } from '../services/cartPriceService';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { asyncRoute } from '../middleware/asyncRoute';
import { requireAuth } from '../middleware/auth';
import { addCartItem } from '../services/cartService';

export const cartRouter = Router();
cartRouter.use(requireAuth);

const quantity = z.number().int().positive().max(2147483647);
const createItem = z.object({
  barcode: z.string().trim().max(40).nullish(),
  name: z.string().trim().min(1).max(250),
  brand: z.string().trim().max(200).nullish(),
  quantity: quantity.optional(),
}).strict();
const updateItem = z.object({
  quantity: quantity.optional(),
  checked: z.boolean().optional(),
}).strict().refine(value => Object.keys(value).length > 0);

cartRouter.get('/', asyncRoute(async (req, res) => {
  const items = await prisma.cartItem.findMany({
    where: { userId: req.user!.userId },
    orderBy: [{ checked: 'asc' }, { createdAt: 'desc' }],
  });
  res.json({ items, serverLocation: Boolean(configuredPoint) });
}));

const coordinates = z.object({
  latitude: z.number().finite().min(-90).max(90),
  longitude: z.number().finite().min(-180).max(180),
});

const configuredPoint = env.priceLatitude && env.priceLongitude ? coordinates.safeParse({
  latitude: Number(env.priceLatitude || NaN),
  longitude: Number(env.priceLongitude || NaN),
}).data : undefined;

cartRouter.route('/prices').all(asyncRoute(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.sendStatus(405);
    return;
  }
  const point = coordinates.safeParse(configuredPoint ?? (req.method === 'GET' ? {
    latitude: Number(req.query.latitude || NaN), longitude: Number(req.query.longitude || NaN),
  } : req.body));
  if (!point.success) {
    console.warn('[Prices] prices LOCATION_MISSING');
    res.status(400).json({ errorCode: 'LOCATION_MISSING', error: 'Fiyatlar için geçerli bir konum gerekli.' });
    return;
  }
  const itemId = typeof req.query.itemId === 'string' ? req.query.itemId : undefined;
  const items = await prisma.cartItem.findMany({ where: { userId: req.user!.userId, id: itemId } })
    .catch(err => { logPriceDbError('CartItem.findMany', err); return null; });
  if (!items) {
    res.status(503).json({ errorCode: 'DB_ERROR', error: 'Sepet okunamadı.' });
    return;
  }
  const prices = [];
  for (const item of items) {
    if (res.destroyed) return;
    prices.push({ itemId: item.id, ...await cartPrice(item, point.data) });
  }
  res.json({ prices });
}));

cartRouter.post('/:id/match', asyncRoute(async (req, res) => {
  const item = await prisma.cartItem.findFirst({ where: { id: req.params.id, userId: req.user!.userId } })
    .catch(err => { logPriceDbError('CartItem.findFirst', err); return undefined; });
  if (item === undefined) {
    res.status(503).json({ errorCode: 'DB_ERROR', error: 'Sepet okunamadı.' });
    return;
  }
  const point = coordinates.safeParse(configuredPoint ?? req.body);
  const selected = z.string().trim().min(1).safeParse(req.body?.marketfiyatiId);
  if (!point.success) {
    console.warn('[Prices] match LOCATION_MISSING');
    res.status(400).json({ errorCode: 'LOCATION_MISSING', error: 'Konum alınamadı.' });
    return;
  }
  if (!item || !selected.success) {
    res.status(400).json({ error: 'Geçersiz ürün seçimi.' });
    return;
  }
  res.json({ itemId: item.id, ...await cartPrice(item, point.data, selected.data) });
}));

cartRouter.post('/', asyncRoute(async (req, res) => {
  const parsed = createItem.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçersiz sepet ürünü.' });
    return;
  }
  const item = await addCartItem(prisma, req.user!.userId, parsed.data);
  res.status(201).json({ item });
}));

cartRouter.patch('/:id', asyncRoute(async (req, res) => {
  const parsed = updateItem.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçersiz adet veya alındı bilgisi.' });
    return;
  }
  const result = await prisma.cartItem.updateMany({
    where: { id: req.params.id, userId: req.user!.userId }, data: parsed.data,
  });
  if (!result.count) res.status(404).json({ error: 'Sepet ürünü bulunamadı.' });
  else res.json({ updated: true });
}));

cartRouter.delete('/checked', asyncRoute(async (req, res) => {
  const result = await prisma.cartItem.deleteMany({
    where: { userId: req.user!.userId, checked: true },
  });
  res.json({ deleted: result.count });
}));

cartRouter.delete('/:id', asyncRoute(async (req, res) => {
  const result = await prisma.cartItem.deleteMany({
    where: { id: req.params.id, userId: req.user!.userId },
  });
  if (!result.count) res.status(404).json({ error: 'Sepet ürünü bulunamadı.' });
  else res.json({ deleted: true });
}));
