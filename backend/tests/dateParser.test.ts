import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractExpiryDatesFromText,
  getDaysRemaining,
  getUrgencyLevel,
} from '../src/utils/dateParser';

test('extractExpiryDatesFromText prioritizes SKT over URT dates', () => {
  const ocrText = 'URT: 01.03.2026\nPARTI: A123\nSKT: 18.12.2026';
  const candidates = extractExpiryDatesFromText(ocrText);

  assert.ok(candidates.length >= 2);
  assert.equal(candidates[0].isoDate, '2026-12-18');
  assert.equal(candidates[0].confidence, 'HIGH');
});

test('extractExpiryDatesFromText supports TETT and Turkish month names', () => {
  const ocrText = 'TETT 25 OCAK 2027';
  const candidates = extractExpiryDatesFromText(ocrText);

  assert.equal(candidates[0]?.isoDate, '2027-01-25');
  assert.equal(candidates[0]?.confidence, 'HIGH');
});

test('extractExpiryDatesFromText supports MM/YYYY as end of month', () => {
  const ocrText = 'EXP 02/2027';
  const candidates = extractExpiryDatesFromText(ocrText);

  assert.equal(candidates[0]?.isoDate, '2027-02-28');
});

test('extractExpiryDatesFromText supports two-digit year DD.MM.YY', () => {
  const ocrText = 'S.K.T. 22/12/26';
  const candidates = extractExpiryDatesFromText(ocrText);

  assert.equal(candidates[0]?.isoDate, '2026-12-22');
});

test('getDaysRemaining and getUrgencyLevel enforce 2-day alert window', () => {
  const today = new Date(Date.UTC(2026, 11, 14)); // 2026-12-14
  const inTwoDays = new Date(Date.UTC(2026, 11, 16));
  const inThreeDays = new Date(Date.UTC(2026, 11, 17));
  const yesterday = new Date(Date.UTC(2026, 11, 13));

  assert.equal(getDaysRemaining(inTwoDays, today), 2);
  assert.equal(getUrgencyLevel(2, 2), 'URGENT');
  assert.equal(getUrgencyLevel(3, 2), 'SOON');
  assert.equal(getDaysRemaining(yesterday, today), -1);
  assert.equal(getUrgencyLevel(-1, 2), 'EXPIRED');
  assert.equal(getDaysRemaining(inThreeDays, today), 3);
});
