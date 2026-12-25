export type PriceErrorCode =
  | 'LOCATION_MISSING' | 'NO_BRANCHES' | 'PROVIDER_HTTP_ERROR' | 'PROVIDER_TIMEOUT'
  | 'PROVIDER_NETWORK' | 'PROVIDER_PAUSED' | 'DB_ERROR' | 'PARSE_ERROR' | 'SELECTION_EXPIRED';

export function logPriceDbError(step: string, error: unknown) {
  const value = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  const code = typeof value === 'string' && /^P\d{4}$/.test(value) ? value : 'UNKNOWN';
  console.warn('[Prices]', step, 'DB_ERROR', code);
  return code;
}
