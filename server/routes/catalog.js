import { Router } from 'express';
import { getProvider, getSelectionProvider } from '../providers/index.js';
import Vehicle from '../models/Vehicle.js';
import { ah } from '../lib/async.js';
import { normalizeVin, validateVin } from '../lib/vin.js';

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

export default r;
