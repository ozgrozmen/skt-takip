import { UrgencyLevel } from '../types';

export function isoToDisplayDate(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}.${parts[1]}.${parts[0]}`;
}

export function displayDateToIso(displayDate: string): string | null {
  const cleaned = displayDate.trim().replace(/[/-]/g, '.');
  const parts = cleaned.split('.');
  if (parts.length !== 3) return null;

  const [ddStr, mmStr, yyyyStr] = parts;
  const day = Number(ddStr);
  const month = Number(mmStr);
  const year = yyyyStr.length === 2 ? 2000 + Number(yyyyStr) : Number(yyyyStr);

  if (
    Number.isNaN(day) ||
    Number.isNaN(month) ||
    Number.isNaN(year) ||
    year < 2020 ||
    year > 2045 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }

  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    return null;
  }

  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function addDaysIso(daysToAdd: number): string {
  const now = new Date();
  const target = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysToAdd)
  );
  return target.toISOString().slice(0, 10);
}

export function formatRemainingBadge(daysRemaining: number): string {
  if (daysRemaining < 0) {
    return `${Math.abs(daysRemaining)} gün geçti`;
  }
  if (daysRemaining === 0) {
    return 'Bugün son gün!';
  }
  if (daysRemaining === 1) {
    return 'Yarın son gün!';
  }
  return `${daysRemaining} gün kaldı`;
}

export function getUrgencyColors(urgency: UrgencyLevel): {
  bg: string;
  border: string;
  text: string;
  badgeBg: string;
} {
  switch (urgency) {
    case 'EXPIRED':
      return { bg: '#FEF2F2', border: '#FCA5A5', text: '#B91C1C', badgeBg: '#FEE2E2' };
    case 'URGENT':
      return { bg: '#FFFBEB', border: '#FCD34D', text: '#B45309', badgeBg: '#FEF3C7' };
    case 'SOON':
      return { bg: '#F0F9FF', border: '#BAE6FD', text: '#0369A1', badgeBg: '#E0F2FE' };
    case 'FRESH':
    default:
      return { bg: '#FFFFFF', border: '#E5E7EB', text: '#047857', badgeBg: '#D1FAE5' };
  }
}
