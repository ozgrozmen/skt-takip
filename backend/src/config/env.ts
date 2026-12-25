import dotenv from 'dotenv';

dotenv.config();

export const env = {
  priceLatitude: process.env.PRICE_DEFAULT_LAT?.trim(),
  priceLongitude: process.env.PRICE_DEFAULT_LON?.trim(),
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: process.env.DATABASE_URL || '',
  jwtSecret: process.env.JWT_SECRET || 'dev-local-secret-change-me',
  expiryAlertDays: Number(process.env.EXPIRY_ALERT_DAYS || 2),
  cronSchedule: process.env.CRON_SCHEDULE || '0 9 * * *',
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || '').trim() || 'gemini-3.1-flash-lite',
  openaiApiKey: (process.env.OPENAI_API_KEY || '').trim(),
};
