import { finishProduct } from '../services/cartService';
import { asyncRoute } from '../middleware/asyncRoute';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { requireAuth } from '../middleware/auth';
import { lookupBarcode } from '../services/barcodeService';
import { recognizeExpiryFromImage } from '../services/ocrService';
import { extractExpiryDatesFromText, getDaysRemaining, getUrgencyLevel } from '../utils/dateParser';
import { normalizeIngredientKey } from '../utils/normalize';

export const productRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

const createProductSchema = z.object({
  name: z.string().min(1, 'Ürün adı zorunludur.').max(120),
  brand: z.string().max(80).nullable().optional(),
  barcode: z.string().max(40).nullable().optional(),
  category: z.string().max(60).optional().default('Diğer'),
  quantity: z.number().positive().optional().default(1),
  unit: z.string().max(20).optional().default('adet'),
  expiryDate: z.string().refine((val) => !Number.isNaN(Date.parse(val)), {
    message: 'Geçerli bir son kullanma tarihi girin (YYYY-MM-DD).',
  }),
  entryMethod: z.enum(['MANUAL', 'OCR', 'BARCODE', 'HYBRID']).optional().default('MANUAL'),
  ocrRawText: z.string().max(2000).nullable().optional(),
  imageUrl: z.string().max(500).nullable().optional(),
  notes: z.string().max(500).nullable().optional(),
  localNotificationId: z.string().max(120).nullable().optional(),
});

const updateProductSchema = createProductSchema.partial().extend({
  status: z.enum(['ACTIVE', 'CONSUMED', 'DISCARDED']).optional(),
});

function parseIsoDateToUtcMidnight(dateStr: string): Date {
  const dateOnly = dateStr.slice(0, 10);
  const parts = dateOnly.split('-').map(Number);
  if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
    return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  }
  const d = new Date(dateStr);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

function formatProductResponse(
  product: {
    id: string;
    name: string;
    normalizedName: string;
    brand: string | null;
    barcode: string | null;
    category: string;
    quantity: number;
    unit: string;
    expiryDate: Date;
    entryMethod: string;
    ocrRawText: string | null;
    imageUrl: string | null;
    notes: string | null;
    status: string;
    localNotificationId: string | null;
    lastNotifiedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  },
  alertDaysBefore: number
) {
  const daysRemaining = getDaysRemaining(product.expiryDate);
  return {
    ...product,
    expiryDateIso: product.expiryDate.toISOString().slice(0, 10),
    daysRemaining,
    urgency: getUrgencyLevel(daysRemaining, alertDaysBefore),
  };
}

productRouter.use(requireAuth);

productRouter.post('/:id/finish', asyncRoute(async (req, res) => {
  const item = await finishProduct(req.user!.userId, req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Bu ürün artık dolabında değil.' });
    return;
  }
  res.json({ item });
}));

productRouter.get('/', asyncRoute(async (req, res) => {
  const userId = req.user!.userId;
  const statusParam = (req.query.status as string | undefined) || 'ACTIVE';
  const filterParam = req.query.filter as string | undefined; // 'urgent' | 'expired' | 'all'
  const search = (req.query.search as string | undefined)?.trim();

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { alertDaysBefore: true },
  });
  const alertDays = user?.alertDaysBefore ?? 2;

  const products = await prisma.product.findMany({
    where: {
      userId,
      status: statusParam === 'ALL' ? undefined : (statusParam as 'ACTIVE' | 'CONSUMED' | 'DISCARDED'),
      name: search ? { contains: search, mode: 'insensitive' } : undefined,
    },
    orderBy: { expiryDate: 'asc' },
  });

  let formatted = products.map((p) => formatProductResponse(p, alertDays));

  if (filterParam === 'urgent') {
    formatted = formatted.filter((p) => p.daysRemaining >= 0 && p.daysRemaining <= alertDays);
  } else if (filterParam === 'expired') {
    formatted = formatted.filter((p) => p.daysRemaining < 0);
  }

  res.json({ products: formatted, alertDaysBefore: alertDays });
}));

productRouter.get('/summary', asyncRoute(async (req, res) => {
  const userId = req.user!.userId;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { alertDaysBefore: true },
  });
  const alertDays = user?.alertDaysBefore ?? 2;

  const [activeProducts, consumedCount, unreadNotifications] = await Promise.all([
    prisma.product.findMany({ where: { userId, status: 'ACTIVE' } }),
    prisma.product.count({ where: { userId, status: 'CONSUMED' } }),
    prisma.notificationLog.count({ where: { userId, isRead: false } }),
  ]);

  let expiringSoonCount = 0;
  let expiredCount = 0;
  let freshCount = 0;

  for (const p of activeProducts) {
    const days = getDaysRemaining(p.expiryDate);
    if (days < 0) expiredCount += 1;
    else if (days <= alertDays) expiringSoonCount += 1;
    else freshCount += 1;
  }

  res.json({
    totalActive: activeProducts.length,
    expiringSoonCount,
    expiredCount,
    freshCount,
    consumedCount,
    unreadNotifications,
    alertDaysBefore: alertDays,
  });
}));

productRouter.get('/barcode/:code', asyncRoute(async (req, res) => {
  const info = await lookupBarcode(req.params.code);
  res.json(info);
}));

productRouter.post('/parse-ocr', asyncRoute(async (req, res) => {
  const schema = z.object({
    rawText: z.string().min(1, 'OCR metni boş olamaz.'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message });
    return;
  }

  const candidates = extractExpiryDatesFromText(parsed.data.rawText);
  const bestDate = candidates[0]?.isoDate ?? null;

  res.json({
    rawText: parsed.data.rawText,
    candidates,
    bestDate,
  });
}));

productRouter.post('/ocr-image', upload.single('image'), asyncRoute(async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'Şu an tarih okunamadı, lütfen tarihi elle girin.' });
    return;
  }

  try {
    const result = await recognizeExpiryFromImage(req.file.buffer, req.file.mimetype);
    console.log('[API][/ocr-image] Özet:', {
      provider: result.provider,
      bestDate: result.bestDate,
      confidence: result.confidence ?? null,
    });
    res.json(result);
  } catch {
    console.warn('[API][/ocr-image] OCR işleme hatası.');
    res.status(500).json({
      error: 'Şu an tarih okunamadı, lütfen tarihi elle girin.',
      rawText: '',
      candidates: [],
      bestDate: null,
    });
  }
}));

productRouter.post('/', asyncRoute(async (req, res) => {
  const parsed = createProductSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz ürün verisi.' });
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: req.user!.userId },
    select: { alertDaysBefore: true },
  });
  const alertDays = user?.alertDaysBefore ?? 2;

  const data = parsed.data;
  const expiryDate = parseIsoDateToUtcMidnight(data.expiryDate);

  const product = await prisma.product.create({
    data: {
      userId: req.user!.userId,
      name: data.name.trim(),
      normalizedName: normalizeIngredientKey(data.name),
      brand: data.brand?.trim() || null,
      barcode: data.barcode?.trim() || null,
      category: data.category,
      quantity: data.quantity,
      unit: data.unit,
      expiryDate,
      entryMethod: data.entryMethod,
      ocrRawText: data.ocrRawText || null,
      imageUrl: data.imageUrl || null,
      notes: data.notes || null,
      localNotificationId: data.localNotificationId || null,
    },
  });

  res.status(201).json({ product: formatProductResponse(product, alertDays) });
}));

productRouter.patch('/:id', asyncRoute(async (req, res) => {
  const existing = await prisma.product.findFirst({
    where: { id: req.params.id, userId: req.user!.userId },
  });
  if (!existing) {
    res.status(404).json({ error: 'Ürün bulunamadı.' });
    return;
  }

  const parsed = updateProductSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz güncelleme verisi.' });
    return;
  }

  const user = await prisma.user.findUnique({
    where: { id: req.user!.userId },
    select: { alertDaysBefore: true },
  });
  const alertDays = user?.alertDaysBefore ?? 2;

  const data = parsed.data;
  const updated = await prisma.product.update({
    where: { id: existing.id },
    data: {
      name: data.name !== undefined ? data.name.trim() : undefined,
      normalizedName: data.name !== undefined ? normalizeIngredientKey(data.name) : undefined,
      brand: data.brand,
      barcode: data.barcode,
      category: data.category,
      quantity: data.quantity,
      unit: data.unit,
      expiryDate: data.expiryDate ? parseIsoDateToUtcMidnight(data.expiryDate) : undefined,
      entryMethod: data.entryMethod,
      ocrRawText: data.ocrRawText,
      imageUrl: data.imageUrl,
      notes: data.notes,
      status: data.status,
      finishedAt: data.status === 'CONSUMED' ? new Date() : data.status ? null : undefined,
      localNotificationId: data.localNotificationId,
    },
  });

  res.json({ product: formatProductResponse(updated, alertDays) });
}));

productRouter.delete('/:id', asyncRoute(async (req, res) => {
  const existing = await prisma.product.findFirst({
    where: { id: req.params.id, userId: req.user!.userId },
  });
  if (!existing) {
    res.status(404).json({ error: 'Ürün bulunamadı.' });
    return;
  }

  await prisma.product.delete({ where: { id: existing.id } });
  res.json({ deleted: true, id: existing.id });
}));
