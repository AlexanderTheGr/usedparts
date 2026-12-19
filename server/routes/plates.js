import { Router } from 'express';
import { ah } from '../lib/async.js';

// Αναζήτηση στοιχείων οχήματος με αριθμό κυκλοφορίας μέσω του δημόσιου API
// https://opencar.data.gov.gr (χωρίς κλειδί, όριο 1 αίτημα/δευτερόλεπτο ανά IP).
const BASE = process.env.OPENCAR_URL || 'https://opencar.data.gov.gr';
const r = Router();

// όλα τα αιτήματα του server βγαίνουν από την ίδια IP → σειριακά, με κενό ≥1,1 s
let chain = Promise.resolve();
let last = 0;
const throttled = (fn) => {
  const run = chain.then(async () => {
    const wait = last + 1100 - Date.now();
    if (wait > 0) await new Promise((ok) => setTimeout(ok, wait));
    try { return await fn(); } finally { last = Date.now(); }
  });
  chain = run.catch(() => {});
  return run;
};

const MSG = {
  400: 'Μη έγκυρη ελληνική πινακίδα.',
  404: 'Δεν βρέθηκαν στοιχεία για αυτή την πινακίδα.',
  429: 'Πολλές αναζητήσεις στη σειρά. Δοκίμασε ξανά σε λίγο.',
  503: 'Το μητρώο οχημάτων δεν απαντά αυτή τη στιγμή. Δοκίμασε ξανά σε λίγο.',
};

r.get('/:plate', ah(async (req, res) => {
  const plate = String(req.params.plate || '').replace(/[\s-]/g, '').toUpperCase().slice(0, 12);
  if (plate.length < 3) return res.status(400).json({ error: MSG[400] });
  const resp = await throttled(() => fetch(`${BASE}/api/v1/vehicles/${encodeURIComponent(plate)}`, {
    headers: { Accept: 'application/json', 'User-Agent': 'usedparts' },
    signal: AbortSignal.timeout(20000),
  })).catch(() => null);
  if (!resp) return res.status(502).json({ error: 'Δεν ήταν δυνατή η σύνδεση με το opencar.data.gov.gr.' });
  if (!resp.ok) {
    const retry = resp.headers.get('retry-after');
    return res.status(resp.status === 404 || resp.status === 400 ? resp.status : 502)
      .json({ error: (MSG[resp.status] || `Σφάλμα από το opencar (${resp.status}).`) + (retry ? ` (σε ${retry} δευτ.)` : '') });
  }
  const data = await resp.json();
  res.json({
    ...data,
    stale: resp.headers.get('x-data-stale') === 'true' ? resp.headers.get('x-data-as-of') || true : false,
    sample: resp.headers.get('x-sample-data') === 'true',
  });
}));

export default r;
