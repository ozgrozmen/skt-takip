import cron from 'node-cron';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { getDaysRemaining } from '../utils/dateParser';

interface ExpoPushMessage {
  to: string;
  sound: 'default';
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

async function sendExpoPushNotifications(messages: ExpoPushMessage[]) {
  if (messages.length === 0) return;

  try {
    await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messages),
    });
  } catch (err) {
    console.warn('Expo push notification error:', err);
  }
}

export function buildExpiryAlertContent(productName: string, daysRemaining: number): {
  type: 'EXPIRY_2_DAYS' | 'EXPIRY_TODAY' | 'EXPIRED';
  title: string;
  body: string;
} {
  if (daysRemaining < 0) {
    return {
      type: 'EXPIRED',
      title: `SKT Geçti: ${productName}`,
      body: `${productName} ürününün son kullanma tarihi ${Math.abs(daysRemaining)} gün önce doldu. Kontrol edip durumunu güncelleyin.`,
    };
  }
  if (daysRemaining === 0) {
    return {
      type: 'EXPIRY_TODAY',
      title: `Bugün Son Gün: ${productName}!`,
      body: `${productName} ürününün son kullanma tarihi bugün doluyor. İsraf etmemek için hemen tarif önerilerine göz atın!`,
    };
  }
  return {
    type: 'EXPIRY_2_DAYS',
    title: `Son ${daysRemaining} Gün: ${productName}`,
    body: `${productName} ürününün son kullanma tarihine ${daysRemaining} gün kaldı. Bu ürünü kullanabileceğiniz yemek tarifleri hazır!`,
  };
}

/**
 * Scans active products and creates notification logs + sends Expo Push Notifications
 * for products within `alertDaysBefore` (default: 2 days) that haven't been notified today.
 */
export async function checkAndDispatchExpiryNotifications(targetUserId?: string) {
  const now = new Date();
  const startOfUtcToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  const users = await prisma.user.findMany({
    where: targetUserId ? { id: targetUserId } : undefined,
    include: {
      products: {
        where: { status: 'ACTIVE' },
      },
    },
  });

  const pushQueue: ExpoPushMessage[] = [];
  let createdCount = 0;

  for (const user of users) {
    const alertWindowDays = user.alertDaysBefore ?? env.expiryAlertDays;

    for (const product of user.products) {
      const daysRemaining = getDaysRemaining(product.expiryDate, now);

      // Alert when product is within <= 2 days (or user's setting) or already expired
      if (daysRemaining > alertWindowDays) continue;

      // Avoid duplicate notification on the same UTC day
      if (product.lastNotifiedAt && product.lastNotifiedAt >= startOfUtcToday) {
        continue;
      }

      const content = buildExpiryAlertContent(product.name, daysRemaining);

      const created = await prisma.$transaction(async tx => {
        // Recheck the status and daily limit after acquiring the product row.
        const claimed = await tx.product.updateMany({
          where: {
            id: product.id, userId: user.id, status: 'ACTIVE',
            OR: [{ lastNotifiedAt: null }, { lastNotifiedAt: { lt: startOfUtcToday } }],
          },
          data: { lastNotifiedAt: now },
        });
        if (!claimed.count) return false;
        await tx.notificationLog.create({
          data: {
            userId: user.id,
            productId: product.id,
            type: content.type,
            title: content.title,
            body: content.body,
          },
        });
        return true;
      });
      if (!created) continue;

      createdCount += 1;

      if (user.pushToken && user.pushToken.startsWith('ExponentPushToken[')) {
        pushQueue.push({
          to: user.pushToken,
          sound: 'default',
          title: content.title,
          body: content.body,
          data: { productId: product.id, daysRemaining, screen: 'Recipes' },
        });
      }
    }
  }

  await sendExpoPushNotifications(pushQueue);

  return {
    checkedUsers: users.length,
    notificationsCreated: createdCount,
    pushSent: pushQueue.length,
  };
}

export function startExpiryCronJob() {
  if (!cron.validate(env.cronSchedule)) {
    console.warn(`Invalid CRON_SCHEDULE "${env.cronSchedule}", skipping cron startup.`);
    return null;
  }

  return cron.schedule(env.cronSchedule, async () => {
    try {
      const result = await checkAndDispatchExpiryNotifications();
      console.log('[ExpiryCron]', result);
    } catch (err) {
      console.error('[ExpiryCron] Bildirim kontrolü başarısız. /health/db bağlantısını kontrol edin.');
    }
  });
}
