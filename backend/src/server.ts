import { networkInterfaces } from 'node:os';
import { createApp } from './app';
import { env } from './config/env';
import { checkDatabase } from './config/prisma';
import { startExpiryCronJob } from './services/notificationService';

const server = createApp().listen(env.port, '0.0.0.0', () => {
  console.log('SKT Takip API listening on 0.0.0.0:' + env.port);
  for (const addresses of Object.values(networkInterfaces())) {
    for (const address of addresses ?? []) {
      if (address.family === 'IPv4' && !address.internal) {
        console.log('LAN: http://' + address.address + ':' + env.port);
      }
    }
  }

  void checkDatabase().then(result => {
    if (result.status === 'ok') console.log('PostgreSQL bağlantısı hazır.', result.durationMs, 'ms');
    else console.error('[PostgreSQL]', result.message, 'API açık. /health/db ile tekrar kontrol edin.');
  });
  startExpiryCronJob();
});

server.on('error', (error: NodeJS.ErrnoException) => {
  console.error('HTTP sunucusu başlatılamadı. Port:', env.port, error.code);
  process.exitCode = 1;
});
