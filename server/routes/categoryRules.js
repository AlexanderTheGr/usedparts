import { Router } from 'express';
import CategoryRule from '../models/CategoryRule.js';
import { ah } from '../lib/async.js';

const r = Router();

// { key: engine } για όλες τις ρυθμίσεις
r.get('/', ah(async (req, res) => {
  const rows = await CategoryRule.find({}, { _id: 0, key: 1, engine: 1 }).lean();
  res.json(Object.fromEntries(rows.map((x) => [x.key, x.engine])));
}));

// body: { key, engine: true | false | null } — null = καμία ρύθμιση (κληρονομεί από την ομάδα)
r.put('/', ah(async (req, res) => {
  const key = String(req.body?.key || '').trim().slice(0, 300);
  if (!key) return res.status(400).json({ error: 'Λείπει η κατηγορία' });
  const { engine } = req.body;
  if (engine === null || engine === undefined) await CategoryRule.deleteOne({ key });
  else await CategoryRule.updateOne({ key }, { $set: { engine: !!engine } }, { upsert: true });
  res.json({ ok: true });
}));

export default r;
