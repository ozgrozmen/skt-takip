import { asyncRoute } from '../middleware/asyncRoute';
import { Router } from 'express';
import { prisma } from '../config/prisma';
import { requireAuth } from '../middleware/auth';
import { checkAndDispatchExpiryNotifications } from '../services/notificationService';

export const notificationRouter = Router();

notificationRouter.use(requireAuth);

notificationRouter.get('/', asyncRoute(async (req, res) => {
  const notifications = await prisma.notificationLog.findMany({
    where: { userId: req.user!.userId },
    orderBy: { sentAt: 'desc' },
    take: 50,
  });
  res.json({ notifications });
}));

notificationRouter.post('/check-expiring', asyncRoute(async (req, res) => {
  const result = await checkAndDispatchExpiryNotifications(req.user!.userId);
  res.json(result);
}));

notificationRouter.patch('/:id/read', asyncRoute(async (req, res) => {
  const existing = await prisma.notificationLog.findFirst({
    where: { id: req.params.id, userId: req.user!.userId },
  });
  if (!existing) {
    res.status(404).json({ error: 'Bildirim bulunamadı.' });
    return;
  }

  const updated = await prisma.notificationLog.update({
    where: { id: existing.id },
    data: { isRead: true },
  });
  res.json({ notification: updated });
}));

notificationRouter.patch('/read-all', asyncRoute(async (req, res) => {
  await prisma.notificationLog.updateMany({
    where: { userId: req.user!.userId, isRead: false },
    data: { isRead: true },
  });
  res.json({ ok: true });
}));
