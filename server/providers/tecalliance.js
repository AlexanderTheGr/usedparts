// TecAlliance Vehicle Identification (VIN Global): VIN → KType/NType και αναλυτικά στοιχεία από το TecDoc.
// Τεκμηρίωση: https://vehicle-identification.tecalliance.services/documentation/vin/v1/swagger
// Πιστοποίηση: X-API-Key (ή X-Provider = TecDoc catalog id, όταν η πρόσβαση γίνεται με έλεγχο IP).
// Κάθε κλήση μάλλον χρεώνει ένα «click» (η απάντηση δίνει lastClickCount), γι' αυτό αποθηκεύεται 30 ημέρες.
import { cached } from '../models/ApiCache.js';

const DAY = 24 * 3600_000;
const base = () => (process.env.TECALLIANCE_BASE_URL || 'https://vehicle-identification.tecalliance.services/api').replace(/\/$/, '');
const httpError = (status, message) => Object.assign(new Error(message), { status });

export const tecallianceConfigured = () => Boolean(process.env.TECALLIANCE_API_KEY || process.env.TECALLIANCE_PROVIDER);

const MSG = {
  400: 'Μη έγκυρο αίτημα (VIN ή χώρα).',
  401: 'Η TecAlliance αρνήθηκε την πρόσβαση (έλεγξε TECALLIANCE_API_KEY / TECALLIANCE_PROVIDER).',
  402: 'Τελείωσαν τα διαθέσιμα clicks του πακέτου TecAlliance.',
  404: 'Η TecAlliance δεν βρήκε όχημα για αυτό το VIN.',
  429: 'Πολλές κλήσεις στη TecAlliance. Δοκίμασε ξανά σε λίγο.',
};

async function raw(country, vin, lang) {
  if (!tecallianceConfigured()) throw httpError(501, 'Λείπουν τα στοιχεία TecAlliance στο .env (TECALLIANCE_API_KEY ή TECALLIANCE_PROVIDER).');
  const headers = { Accept: 'application/json' };
  if (process.env.TECALLIANCE_API_KEY) headers['X-API-Key'] = process.env.TECALLIANCE_API_KEY;
  if (process.env.TECALLIANCE_PROVIDER) headers['X-Provider'] = process.env.TECALLIANCE_PROVIDER;
  const qs = lang ? `?lang=${encodeURIComponent(lang)}` : '';
  const res = await fetch(`${base()}/v1/vin/${country}/${vin}${qs}`, { headers, signal: AbortSignal.timeout(30_000) }).catch(() => null);
  if (!res) throw httpError(502, 'Δεν ήταν δυνατή η σύνδεση με την TecAlliance.');
  const txt = await res.text();
  let j = null;
  try { j = JSON.parse(txt); } catch {}
  if (!res.ok) {
    const key = process.env.TECALLIANCE_API_KEY;
    const detail = String(j?.error?.message || txt || '').split(key || '\u0000').join('[απόκρυψη]').slice(0, 200);
    console.error('TecAlliance', res.status, country, vin, detail);
    throw httpError(res.status === 404 ? 404 : 502, (MSG[res.status] || `Σφάλμα TecAlliance (HTTP ${res.status})`) + (detail && !MSG[res.status] ? `: ${detail}` : ''));
  }
  return j;
}

/** Αναζήτηση VIN. country: 2 γράμματα ISO, lang: γλώσσα (π.χ. el, en, de). */
export function vinLookup(vin, { country, lang } = {}) {
  const c = String(country || process.env.TECALLIANCE_COUNTRY || 'GR').toUpperCase();
  const l = String(lang || process.env.TECALLIANCE_LANG || 'el').toLowerCase();
  if (!/^[A-Z]{2}$/.test(c)) throw httpError(400, 'Μη έγκυρη χώρα');
  if (!/^[a-z]{2}$/.test(l)) throw httpError(400, 'Μη έγκυρη γλώσσα');
  return cached(`ta:vin:${c}:${l}:${vin}`, 30 * DAY, () => raw(c, vin, l));
}
