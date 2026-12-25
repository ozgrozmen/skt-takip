import { PrismaClient } from '@prisma/client';
import { env } from './env';

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function datasourceUrl() {
  try {
    const url = new URL(env.databaseUrl);
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) return env.databaseUrl;
    for (const key of ['connect_timeout', 'pool_timeout']) {
      const seconds = Number(url.searchParams.get(key));
      if (!(seconds > 0 && seconds <= 10)) url.searchParams.set(key, '10');
    }
    return url.toString();
  } catch {
    return env.databaseUrl;
  }
}

export const prisma = globalForPrisma.prisma ?? new PrismaClient({
  datasourceUrl: datasourceUrl() || undefined,
  log: [],
});

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

// The first query connects lazily. Bound the entire probe, including pool wait.
export async function checkDatabase(
  query: () => PromiseLike<Array<{ result: number }>> = () => prisma.$queryRaw`SELECT 1 AS result`
) {
  const started = Date.now();
  const timeout = new Error('timeout');
  let timer: NodeJS.Timeout | undefined;
  try {
    const rows = await Promise.race([
      query(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(timeout), 10_000);
      }),
    ]);
    return { status: 'ok' as const, result: rows[0].result, durationMs: Date.now() - started };
  } catch (error) {
    const message = error === timeout
      ? 'Veritabanı kontrolü zaman aşımına uğradı (10 sn).'
      : 'Veritabanına bağlanılamadı. Ağ erişimini ve Supabase bağlantı ayarlarını kontrol edin.';
    return { status: 'error' as const, message, durationMs: Date.now() - started };
  } finally {
    clearTimeout(timer);
  }
}
