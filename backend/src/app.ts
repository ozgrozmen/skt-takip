import { cartRouter } from './routes/cartRoutes';
import { Prisma } from '@prisma/client';
import { checkDatabase } from './config/prisma';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { authRouter } from './routes/authRoutes';
import { notificationRouter } from './routes/notificationRoutes';
import { productRouter } from './routes/productRoutes';
import { recipeRouter } from './routes/recipeRoutes';

export function createApp(probe = checkDatabase) {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/health/db', async (_req, res) => {
    const result = await probe();
    res.status(result.status === 'ok' ? 200 : 503).json(result);
  });

  app.use('/api/auth', authRouter);
  app.use('/api/cart', cartRouter);
  app.use('/api/products', productRouter);
  app.use('/api/recipes', recipeRouter);
  app.use('/api/notifications', notificationRouter);

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err instanceof Prisma.PrismaClientInitializationError ||
        (err instanceof Prisma.PrismaClientKnownRequestError &&
          ['P1000', 'P1001', 'P1002', 'P1008', 'P1017', 'P2024'].includes(err.code))) {
      res.status(503).json({ error: 'Sunucuya erişildi ancak veritabanı bağlantısı kurulamadı.' });
      return;
    }
    console.error('API isteği başarısız.', _req.method, _req.route?.path);
    res.status(500).json({ error: 'Sunucu hatası oluştu.' });
  });

  return app;
}
