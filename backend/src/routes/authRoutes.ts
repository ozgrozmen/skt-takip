import { asyncRoute } from '../middleware/asyncRoute';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { requireAuth, signAuthToken } from '../middleware/auth';

export const authRouter = Router();

const registerSchema = z.object({
  email: z.string().email('Geçerli bir e-posta adresi girin.'),
  password: z.string().min(6, 'Şifre en az 6 karakter olmalıdır.'),
  name: z.string().min(2, 'Ad en az 2 karakter olmalıdır.').max(80),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

authRouter.post('/register', asyncRoute(async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Geçersiz kayıt verisi.' });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    res.status(409).json({ error: 'Bu e-posta adresi zaten kayıtlı.' });
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const user = await prisma.user.create({
    data: {
      email,
      passwordHash,
      name: parsed.data.name.trim(),
      alertDaysBefore: 2,
    },
    select: { id: true, email: true, name: true, alertDaysBefore: true, createdAt: true },
  });

  const token = signAuthToken({ userId: user.id, email: user.email });
  res.status(201).json({ token, user });
}));

authRouter.post('/login', asyncRoute(async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'E-posta ve şifre gereklidir.' });
    return;
  }

  const email = parsed.data.email.toLowerCase().trim();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    res.status(401).json({ error: 'E-posta veya şifre hatalı.' });
    return;
  }

  const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: 'E-posta veya şifre hatalı.' });
    return;
  }

  const token = signAuthToken({ userId: user.id, email: user.email });
  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      alertDaysBefore: user.alertDaysBefore,
    },
  });
}));

authRouter.get('/me', requireAuth, asyncRoute(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.userId },
    select: {
      id: true,
      email: true,
      name: true,
      alertDaysBefore: true,
      pushToken: true,
      createdAt: true,
    },
  });

  if (!user) {
    res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
    return;
  }

  res.json({ user });
}));

authRouter.patch('/settings', requireAuth, asyncRoute(async (req, res) => {
  const schema = z.object({
    name: z.string().min(2).max(80).optional(),
    alertDaysBefore: z.number().int().min(1).max(14).optional(),
    pushToken: z.string().max(255).nullable().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçersiz ayar verisi.' });
    return;
  }

  const user = await prisma.user.update({
    where: { id: req.user!.userId },
    data: parsed.data,
    select: {
      id: true,
      email: true,
      name: true,
      alertDaysBefore: true,
      pushToken: true,
    },
  });

  res.json({ user });
}));
