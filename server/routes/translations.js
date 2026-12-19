import { Router } from 'express';
import Translation from '../models/Translation.js';
import { ah } from '../lib/async.js';

const r = Router();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Λίστα με φίλτρα: kind, q (γερμανικά ή ελληνικά), status = all | pending | reviewed | manual
r.get('/', ah(async (req, res) => {
  const kind = String(req.query.kind || 'term');
  const status = String(req.query.status || 'all');
  const q = String(req.query.q || '').trim().slice(0, 100);
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  const page = Math.max(Number(req.query.page) || 1, 1);

  const filter = { kind };
  if (status === 'pending') filter.reviewed = false;
  if (status === 'reviewed') filter.reviewed = true;
  if (status === 'manual') filter.source = 'manual';
  if (q) {
    const rx = new RegExp(esc(q), 'i');
    filter.$or = [{ de: rx }, { el: rx }, { aiEl: rx }, { alt: rx }];
  }
  const [items, total, kinds] = await Promise.all([
    Translation.find(filter).sort({ count: -1, de: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Translation.countDocuments(filter),
    Translation.aggregate([{ $group: { _id: '$kind', total: { $sum: 1 }, reviewed: { $sum: { $cond: ['$reviewed', 1, 0] } } } }]),
  ]);
  res.json({ items, total, page, limit, kinds: Object.fromEntries(kinds.map((k) => [k._id, { total: k.total, reviewed: k.reviewed }])) });
}));

// Αποθήκευση μετάφρασης ή/και έγκριση. Η χειροκίνητη αλλαγή δεν ξαναγράφεται από το AI.
r.patch('/:id', ah(async (req, res) => {
  const t = await Translation.findById(req.params.id);
  if (!t) return res.status(404).json({ error: 'Δεν βρέθηκε' });
  if (typeof req.body.el === 'string') {
    const el = req.body.el.trim().slice(0, 300);
    if (!el) return res.status(400).json({ error: 'Η μετάφραση δεν μπορεί να είναι κενή' });
    t.el = el;
    t.source = el === t.aiEl ? 'ai' : 'manual';
  }
  if (typeof req.body.reviewed === 'boolean') t.reviewed = req.body.reviewed;
  await t.save();
  res.json(t);
}));

export default r;
