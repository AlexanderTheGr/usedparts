// Τιμές αναφοράς για ένα ανταλλακτικό: τιμή γνησίου (από τον κατάλογο του API) και τιμή aftermarket (τιμοκατάλογος).
import AftermarketPrice from '../models/AftermarketPrice.js';
import VehicleCatalog from '../models/VehicleCatalog.js';

export const normOem = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// Map normOem → [{ amCode, price }] με τη φθηνότερη πρώτη
export async function amLookup(codes) {
  const keys = [...new Set((codes || []).map(normOem).filter(Boolean))];
  const out = new Map();
  if (!keys.length) return out;
  const rows = await AftermarketPrice.find({ oem: { $in: keys } }, { _id: 0, oem: 1, amCode: 1, price: 1 }).sort({ price: 1 }).lean();
  for (const r of rows) {
    if (!out.has(r.oem)) out.set(r.oem, []);
    out.get(r.oem).push({ amCode: r.amCode, price: r.price });
  }
  return out;
}

// Map normOem → τιμή γνησίου από τον αποθηκευμένο κατάλογο OE του οχήματος (για παλιές καταχωρήσεις)
export async function oeLookup(vehicleId, codes) {
  const keys = new Set((codes || []).map(normOem).filter(Boolean));
  const out = new Map();
  if (!keys.size || !vehicleId) return out;
  const cat = await VehicleCatalog.findOne({ vehicle: vehicleId, kind: 'oe' }, { 'parts.number': 1, 'parts.price': 1 }).lean();
  for (const p of cat?.parts || []) {
    const k = normOem(p.number);
    if (keys.has(k) && p.price != null && !out.has(k)) out.set(k, p.price);
  }
  return out;
}

// Σύνοψη για λίστα: φθηνότερη τιμή γνησίου και aftermarket ανάμεσα στους κωδικούς της καταχώρησης
export function summarize(part, am) {
  const oe = (part.oePrices || []).filter((x) => x.price != null).sort((a, b) => a.price - b.price)[0];
  let best = null;
  for (const c of part.oemCodes || []) for (const x of am.get(normOem(c)) || []) if (!best || x.price < best.price) best = { ...x, oem: c };
  return { oe: oe ? { price: oe.price, code: oe.code } : null, am: best };
}
