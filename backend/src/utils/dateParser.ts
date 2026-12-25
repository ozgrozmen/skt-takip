export interface ParsedDateCandidate {
  isoDate: string; // YYYY-MM-DD
  matchedText: string;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  reason: string;
}

const TURKISH_MONTHS: Record<string, number> = {
  ocak: 1,
  oca: 1,
  jan: 1,
  subat: 2,
  sub: 2,
  feb: 2,
  mart: 3,
  mar: 3,
  nisan: 4,
  nis: 4,
  apr: 4,
  mayis: 5,
  may: 5,
  haziran: 6,
  haz: 6,
  jun: 6,
  temmuz: 7,
  tem: 7,
  jul: 7,
  agustos: 8,
  agu: 8,
  aug: 8,
  eylul: 9,
  eyl: 9,
  sep: 9,
  ekim: 10,
  eki: 10,
  oct: 10,
  kasim: 11,
  kas: 11,
  nov: 11,
  aralik: 12,
  ara: 12,
  dec: 12,
};

const EXPIRY_KEYWORDS = [
  'skt',
  's k t',
  'tett',
  't e t t',
  'son kullanma',
  'son tuketim',
  'tavsiye edilen',
  'exp',
  'expiry',
  'best before',
  'bbe',
  'use by',
];

const PRODUCTION_KEYWORDS = ['urt', 'u r t', 'uretim', 'prod', 'mfg', 'prd'];

function normalizeForDateSearch(text: string): string {
  return text
    .toLocaleLowerCase('tr-TR')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u');
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 2020 || year > 2045) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function normalizeTwoDigitYear(yy: number): number {
  return yy >= 80 ? 1900 + yy : 2000 + yy;
}

function evaluateContext(normalizedText: string, index: number): {
  hasExpiryKeyword: boolean;
  hasProductionKeyword: boolean;
} {
  const start = Math.max(0, index - 28);
  const windowText = normalizedText.slice(start, index);
  const hasExpiryKeyword = EXPIRY_KEYWORDS.some((kw) => windowText.includes(kw));
  const hasProductionKeyword = PRODUCTION_KEYWORDS.some((kw) => windowText.includes(kw));
  return { hasExpiryKeyword, hasProductionKeyword };
}

/**
 * Extracts candidate expiration dates from raw OCR text on grocery packaging.
 * Supports: DD.MM.YYYY, DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD, DD.MM.YY, MM/YYYY, "15 OCAK 2027".
 */
export function extractExpiryDatesFromText(rawText: string): ParsedDateCandidate[] {
  if (!rawText || !rawText.trim()) return [];

  const normalized = normalizeForDateSearch(rawText);
  const candidates: Array<ParsedDateCandidate & { score: number }> = [];

  const pushCandidate = (
    year: number,
    month: number,
    day: number,
    matchedText: string,
    index: number,
    baseConfidence: 'HIGH' | 'MEDIUM' | 'LOW',
    baseReason: string
  ) => {
    if (!isValidCalendarDate(year, month, day)) return;
    const { hasExpiryKeyword, hasProductionKeyword } = evaluateContext(normalized, index);

    let score = baseConfidence === 'HIGH' ? 30 : baseConfidence === 'MEDIUM' ? 20 : 10;
    let confidence = baseConfidence;
    let reason = baseReason;

    if (hasExpiryKeyword) {
      score += 40;
      confidence = 'HIGH';
      reason = `SKT/TETT etiketi yanında tespit edildi (${baseReason})`;
    } else if (hasProductionKeyword) {
      score -= 25;
      confidence = 'LOW';
      reason = `Üretim tarihi (ÜRT) yakınında olabilir (${baseReason})`;
    }

    candidates.push({
      isoDate: toIsoDate(year, month, day),
      matchedText,
      confidence,
      reason,
      score,
    });
  };

  // 1. YYYY-MM-DD or YYYY.MM.DD or YYYY/MM/DD
  const ymdRegex = /\b(20\d{2})[./-](\d{1,2})[./-](\d{1,2})\b/g;
  for (const match of normalized.matchAll(ymdRegex)) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    pushCandidate(year, month, day, match[0], match.index ?? 0, 'HIGH', 'YYYY-AA-GG formatı');
  }

  // 2. DD.MM.YYYY or DD/MM/YYYY or DD-MM-YYYY or DD:MM:YYYY or DD MM YYYY
  const dmy4Regex = /\b(\d{1,2})[./:\-\s](\d{1,2})[./:\-\s](20\d{2})\b/g;
  for (const match of normalized.matchAll(dmy4Regex)) {
    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);
    pushCandidate(year, month, day, match[0], match.index ?? 0, 'HIGH', 'GG.AA.YYYY formatı');
  }

  // 3. DD.MM.YY or DD/MM/YY or DD-MM-YY
  const dmy2Regex = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{2})\b/g;
  for (const match of normalized.matchAll(dmy2Regex)) {
    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = normalizeTwoDigitYear(Number(match[3]));
    pushCandidate(year, month, day, match[0], match.index ?? 0, 'MEDIUM', 'GG.AA.YY formatı');
  }

  // 4. Textual Turkish/English month: "15 OCAK 2027" or "15 OCA 27"
  const monthNamesPattern = Object.keys(TURKISH_MONTHS).join('|');
  const textualRegex = new RegExp(`\\b(\\d{1,2})\\s*(${monthNamesPattern})\\s*(\\d{2,4})\\b`, 'g');
  for (const match of normalized.matchAll(textualRegex)) {
    const day = Number(match[1]);
    const month = TURKISH_MONTHS[match[2]];
    const rawYear = Number(match[3]);
    const year = rawYear < 100 ? normalizeTwoDigitYear(rawYear) : rawYear;
    pushCandidate(year, month, day, match[0], match.index ?? 0, 'HIGH', 'Ay isimli tarih formatı');
  }

  // 5. MM/YYYY or MM.YYYY (month-only expiry -> assumes last day of that month)
  const myRegex = /\b(\d{1,2})[./-](20\d{2})\b/g;
  for (const match of normalized.matchAll(myRegex)) {
    const month = Number(match[1]);
    const year = Number(match[2]);
    if (month >= 1 && month <= 12) {
      const day = lastDayOfMonth(year, month);
      pushCandidate(
        year,
        month,
        day,
        match[0],
        match.index ?? 0,
        'LOW',
        'Ay/Yıl formatı (ayın son günü varsayıldı)'
      );
    }
  }

  // Deduplicate by isoDate keeping highest score
  const bestByIso = new Map<string, ParsedDateCandidate & { score: number }>();
  for (const c of candidates) {
    const existing = bestByIso.get(c.isoDate);
    if (!existing || c.score > existing.score) {
      bestByIso.set(c.isoDate, c);
    }
  }

  // If multiple dates exist (e.g., ÜRT + SKT) without explicit keywords, later date is usually SKT
  return Array.from(bestByIso.values())
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.isoDate.localeCompare(a.isoDate);
    })
    .map(({ score: _score, ...rest }) => rest);
}

/**
 * Computes whole calendar days remaining from `now` (UTC date) to `expiryDate` (UTC date).
 */
export function getDaysRemaining(expiryDate: Date, now: Date = new Date()): number {
  const utcToday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const utcExpiry = Date.UTC(
    expiryDate.getUTCFullYear(),
    expiryDate.getUTCMonth(),
    expiryDate.getUTCDate()
  );
  return Math.round((utcExpiry - utcToday) / (1000 * 60 * 60 * 24));
}

export type UrgencyLevel = 'EXPIRED' | 'URGENT' | 'SOON' | 'FRESH';

export function getUrgencyLevel(daysRemaining: number, alertDaysBefore = 2): UrgencyLevel {
  if (daysRemaining < 0) return 'EXPIRED';
  if (daysRemaining <= alertDaysBefore) return 'URGENT';
  if (daysRemaining <= 5) return 'SOON';
  return 'FRESH';
}
