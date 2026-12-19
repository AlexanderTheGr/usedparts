import { Router } from 'express';
import SearchHistory from '../models/SearchHistory.js';
import { ah } from '../lib/async.js';

const KEEP = 50;
const KINDS = ['plate', 'vin', 'vin2', 'vin3', 'manual'];
const r = Router();

r.get('/', ah(async (req, res) => {
  const kind = String(req.query.kind || '');
  if (!KINDS.includes(kind)) return res.status(400).json({ error: 'Μη έγκυρο είδος' });
  res.json(await SearchHistory.find({ kind }, { kind: 1, query: 1, label: 1, updatedAt: 1 }).sort({ updatedAt: -1 }).limit(KEEP).lean());
}));

// ίδια αναζήτηση ξανά → ανεβαίνει στην κορυφή (όχι διπλή εγγραφή)· κρατιούνται οι τελευταίες 50 ανά είδος
r.post('/', ah(async (req, res) => {
  const kind = String(req.body?.kind || '');
  const query = String(req.body?.query || '').trim().slice(0, 500);
  const label = String(req.body?.label || '').trim().slice(0, 300);
  if (!KINDS.includes(kind) || !query) return res.status(400).json({ error: 'Μη έγκυρη αναζήτηση' });
  const doc = await SearchHistory.findOneAndUpdate({ kind, query }, { $set: { label, user: String(req.user || '') } }, { upsert: true, new: true, timestamps: true });
  const old = await SearchHistory.find({ kind }, { _id: 1 }).sort({ updatedAt: -1 }).skip(KEEP).lean();
  if (old.length) await SearchHistory.deleteMany({ _id: { $in: old.map((x) => x._id) } });
  res.status(201).json({ ok: true });
}));

r.delete('/:id', ah(async (req, res) => {
  await SearchHistory.deleteOne({ _id: req.params.id });
  res.json({ ok: true });
}));

export default r;
