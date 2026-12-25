const TURKISH_CHAR_MAP: Record<string, string> = {
  ç: 'c',
  ğ: 'g',
  ı: 'i',
  İ: 'i',
  ö: 'o',
  ş: 's',
  ü: 'u',
  â: 'a',
  î: 'i',
  û: 'u',
};

const STOP_WORDS = new Set([
  'taze',
  'organik',
  'dogal',
  'yarim',
  'yagli',
  'tam',
  'az',
  'light',
  'paket',
  'adet',
  'kutu',
  'sise',
  'poset',
  'gram',
  'gr',
  'kg',
  'ml',
  'lt',
  'litre',
  'buyuk',
  'kucuk',
  'orta',
  'boy',
  'ev',
  'yapimi',
]);

/**
 * Normalizes Turkish product/ingredient names for resilient matching.
 * Example: "Tam Yağlı Süt 1L" -> "sut", "Kaşar Peyniri" -> "kasar peynir"
 */
export function normalizeText(input: string): string {
  const lower = input
    .trim()
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[çğıİöşüâîû]/g, (ch) => TURKISH_CHAR_MAP[ch] ?? ch)
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return lower;
}

export function extractIngredientTokens(input: string): string[] {
  const normalized = normalizeText(input);
  if (!normalized) return [];

  return normalized
    .split(' ')
    .filter(
      (token) =>
        token.length >= 2 &&
        !STOP_WORDS.has(token) &&
        !/^\d+(?:g|gr|kg|ml|lt|l|adet)?$/.test(token)
    )
    .map((token) => stripTurkishSuffix(token));
}

function stripTurkishSuffix(word: string): string {
  // Light stemming for common plural/possessive suffixes in Turkish grocery names
  const suffixes = ['lari', 'leri', 'nin', 'nun', 'lar', 'ler', 'si', 'su', 'i', 'u'];
  for (const suffix of suffixes) {
    if (word.length > suffix.length + 2 && word.endsWith(suffix)) {
      return word.slice(0, -suffix.length);
    }
  }
  return word;
}

export function normalizeIngredientKey(input: string): string {
  const tokens = extractIngredientTokens(input);
  if (tokens.length === 0) return normalizeText(input);
  return tokens.join(' ');
}
