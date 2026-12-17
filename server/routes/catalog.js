import { Router } from 'express';
import { getProvider } from '../providers/index.js';
import { ah } from '../lib/async.js';

const r = Router();

r.get('/vin/:vin', ah(async (req, res) => res.json(await getProvider().decodeVin(req.params.vin))));
r.get('/makes', ah(async (req, res) => res.json(await getProvider().listMakes())));
r.get('/makes/:makeId/models', ah(async (req, res) => res.json(await getProvider().listModels(req.params.makeId))));
r.get('/models/:modelId/types', ah(async (req, res) => res.json(await getProvider().listTypes(req.params.modelId))));

export default r;
