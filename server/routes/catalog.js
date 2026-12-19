import { Router } from 'express';
import { getProvider, getSelectionProvider } from '../providers/index.js';
import Vehicle from '../models/Vehicle.js';
import { ah } from '../lib/async.js';
import { normalizeVin, validateVin } from '../lib/vin.js';
import { carkit24Configured, subTypesByVin, graphicGroups, graphic } from '../providers/carkit24.js';
import { translationMap, registerNames, tr } from '../lib/i18n.js';
import { vinLookup } from '../providers/tecalliance.js';

const r = Router();

// Βήμα 1 (δωρεάν): μπορεί να ταυτοποιηθεί το VIN; Δεν χρεώνει αναζήτηση.
// Επιστρέφει και το όχημα αν υπάρχει ήδη στη βάση, ώστε να μην πληρώσουμε ξανά.
r.get('/vin/:vin/check', ah(async (req, res) => {
  const vin = normalizeVin(req.params.vin);
  const bad = validateVin(vin);
  if (bad) return res.status(400).json({ error: bad });
  const existing = await Vehicle.findOne({ vin }).select('_id make model variant year').lean();
  const p = getProvider();
  const check = p.checkVin ? await p.checkVin(vin) : { vin, valid: true, possible: 'POSSIBLE' };
  res.json({ ...check, provider: p.name, existing });
}));
// Επιλογή οχήματος χωρίς VIN: μάρκα → σειρά → μοντέλο → έκδοση
r.get('/makes', ah(async (req, res) => res.json(await getSelectionProvider().listMakes())));
r.get('/makes/:makeId/groups', ah(async (req, res) => res.json(await getSelectionProvider().listGroups(req.params.makeId))));
r.get('/groups/:groupId/models', ah(async (req, res) => res.json(await getSelectionProvider().listModels(req.params.groupId))));
r.get('/models/:modelId/types', ah(async (req, res) => res.json(await getSelectionProvider().listTypes(req.params.modelId))));

// --- VIN2 (δοκιμαστικό): VIN → εκδόσεις CarKit24 → μοντέλο από επιλογή → κατηγορίες σχεδίων → κωδικοί ---
// Δεν δημιουργεί όχημα ούτε ανταλλακτικά. Η CarKit24 χρειάζεται το μοντέλο (mainType) για τις κατηγορίες.
const vin2 = (req) => {
  if (!carkit24Configured()) throw Object.assign(new Error('Η CarKit24 δεν είναι ρυθμισμένη (.env)'), { status: 501 });
  const vin = normalizeVin(req.params.vin);
  const bad = validateVin(vin);
  if (bad) throw Object.assign(new Error(bad), { status: 400 });
  return vin;
};
const idOk = (x) => /^[A-Za-z0-9]{1,40}$/.test(String(x || ''));
r.get('/vin2/:vin/subtypes', ah(async (req, res) => {
  const vin = vin2(req);
  res.json({ vin, subTypes: await subTypesByVin(vin) });
}));
// κατηγορίες σχεδίων για VIN + μοντέλο· match = αν η έκδοση του VIN ανήκει στο μοντέλο που διαλέχτηκε
r.get('/vin2/:vin/groups', ah(async (req, res) => {
  const vin = vin2(req);
  const mainTypeId = String(req.query.mainType || '');
  if (!idOk(mainTypeId)) return res.status(400).json({ error: 'Διάλεξε μοντέλο' });
  const [subs, types, raw, map] = await Promise.all([
    subTypesByVin(vin), getSelectionProvider().listTypes(mainTypeId), graphicGroups(vin, mainTypeId), translationMap(),
  ]);
  const ids = new Set(types.map((t) => t.id));
  registerNames('group', raw.map((g) => g.name));
  const groups = raw.map((g) => ({ ...g, ...tr(map, g.name) })).sort((a, b) => a.name.localeCompare(b.name, 'el', { numeric: true }));
  res.json({ match: subs.length ? subs.some((s) => ids.has(s.id)) : null, groups });
}));
r.get('/vin2/:vin/groups/:groupId', ah(async (req, res) => {
  const vin = vin2(req);
  if (!idOk(req.params.groupId)) return res.status(400).json({ error: 'Μη έγκυρη κατηγορία' });
  const g = await graphic(vin, req.params.groupId);
  registerNames('article', (g.parts || []).flatMap((p) => [p.name, p.genericName]));
  const map = await translationMap();
  res.json({
    svg: g.svg, codes: g.codes, dvnCount: g.dvnCount, unresolved: g.unresolved,
    parts: (g.parts || []).map((p) => ({ ...p, ...tr(map, p.name) })),
  });
}));

// --- VIN3 (δοκιμαστικό): TecAlliance VIN Global → όλα τα στοιχεία (κινητήρας, Euro, ελαστικά, υγρά…) ---
r.get('/vin3/:vin', ah(async (req, res) => {
  const vin = normalizeVin(req.params.vin);
  const bad = validateVin(vin);
  if (bad) return res.status(400).json({ error: bad });
  res.json(await vinLookup(vin, { country: req.query.country, lang: req.query.lang }));
}));

export default r;
