import { normalizeText } from './normalize';

export type ProductType = 'COOKABLE' | 'DESSERT_USABLE' | 'READY_TO_EAT';

const ready = /\b(cipsi?|cola|kola|gazoz|soda|ayran|limonata|icecek\w*|meyve suyu|maden suyu|hazir atistirmalik|kraker|patlamis misir)\b/;
const dessert = /\b(gofret\w*|cikolata\w*|biskuvi\w*|dondurma\w*|tatli|tatlisi|puding|kek|kurabiye|wafer|chocolate)\b/;
const cookable = /\b(sut|yogurt|peynir\w*|kasar|yumurta\w*|tereyag\w*|krema|et|dana|kuzu|kiyma|tavuk|balik|baligi|sebze|meyve|muz|elma|armut|cilek|portakal|domates|patates|biber|kabak|sogan|havuc|mantar|ispanak|marul|misir|makarna|pirinc|mercimek|bulgur|un|irmik|seker|yulaf|ekmek|yufka|zeytinyagi|nisasta)\b/;

export function classifyProduct(name: string, category = ''): ProductType {
  const product = normalizeText(name);
  const group = normalizeText(category);
  if (ready.test(product)) return 'READY_TO_EAT';
  if (dessert.test(product)) return 'DESSERT_USABLE';
  if (cookable.test(product)) return 'COOKABLE';
  if (dessert.test(group)) return 'DESSERT_USABLE';
  if (ready.test(group) || group.includes('atistirmalik')) return 'READY_TO_EAT';
  return cookable.test(group) || /temel gida|firin|kahvaltilik/.test(group)
    ? 'COOKABLE' : 'READY_TO_EAT';
}
