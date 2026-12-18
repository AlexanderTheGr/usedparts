import { Router } from 'express';
import { getProvider } from '../providers/index.js';
import { ah } from '../lib/async.js';
import { normalizeVin, validateVin } from '../lib/vin.js';

const r = Router();

r.get('/vin/:vin', ah(async (req, res) => {
  const vin = normalizeVin(req.params.vin);
  const bad = validateVin(vin);
  if (bad) return res.status(400).json({ error: bad });
  res.json(await getProvider().decodeVin(vin));
}));
r.get('/makes', ah(async (req, res) => res.json(await getProvider().listMakes())));
r.get('/makes/:makeId/models', ah(async (req, res) => res.json(await getProvider().listModels(req.params.makeId))));
r.get('/models/:modelId/types', ah(async (req, res) => res.json(await getProvider().listTypes(req.params.modelId))));

export default r;
