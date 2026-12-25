import assert from 'node:assert/strict';
import test from 'node:test';
import { env } from '../src/config/env';
import { recognizeExpiryFromImage } from '../src/services/ocrService';

test('Gemini photo OCR and manual entry', async (t) => {
  const key = env.geminiApiKey;
  t.after(() => { env.geminiApiKey = key; });
  const scan = () => recognizeExpiryFromImage(Buffer.from('test'));
  let status = 200;
  const fields = { expiryDate: '2028-02-29' as string | null, productName: 'Peynir', brand: 'Test', confidence: 0.95 };
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json(
    status === 429 ? { error: { code: 429, message: 'quota' } } :
      { candidates: [{ content: { parts: [{ text: JSON.stringify(fields) }] } }] },
    { status }
  ));
  env.geminiApiKey = '';
  assert.equal((await scan()).provider, 'MANUAL');
  assert.equal(request.mock.callCount(), 0);
  env.geminiApiKey = 'test-key';
  const result = await scan();
  assert.equal(result.bestDate, fields.expiryDate);
  assert.equal(result.detectedBrand, fields.brand);
  assert.equal(result.detectedProductName, fields.productName);
  for (const date of [null, '2027-02-29', '2027-02']) {
    fields.expiryDate = date;
    assert.equal((await scan()).bestDate, null);
  }
  fields.expiryDate = '2027-01-01';
  fields.confidence = 0.4;
  assert.equal((await scan()).bestDate, null);
  status = 429;
  assert.equal((await scan()).provider, 'MANUAL');
});
