import { Router } from 'express';
import Translation from '../models/Translation.js';
import { ah } from '../lib/async.js';
import { invalidateTranslations } from '../lib/i18n.js';
import { startAiTranslate, jobStatus, AI_KINDS } from '../lib/aiTranslate.js';

const r = Router();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Φίλτρο από kind, q (γερμανικά ή ελληνικά), status = all | new (χωρίς μετάφραση) | pending | reviewed | manual
function buildFilter(src) {
  const kind = String(src.kind || 'term');
  const status = String(src.status || 'all');
  const q = String(src.q || '').trim().slice(0, 100);
  const filter = { kind };
  if (status === 'new') filter.el = { $in: ['', null] };
  if (status === 'pending') filter.reviewed = false;
  if (status === 'reviewed') filter.reviewed = true;
  if (status === 'manual') filter.source = 'manual';
  if (q) {
    const rx = new RegExp(esc(q), 'i');
    filter.$or = [{ de: rx }, { el: rx }, { aiEl: rx }, { alt: rx }];
  }
  return filter;
}
// Προς έγκριση: μη ελεγμένες με μη κενή τελική μετάφραση
const approvable = (filter) => ({ ...filter, reviewed: false, el: { $nin: ['', null] } });

r.get('/', ah(async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  const page = Math.max(Number(req.query.page) || 1, 1);
  const filter = buildFilter(req.query);
  const [items, total, approvableCount, kinds] = await Promise.all([
    Translation.find(filter).sort({ count: -1, de: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Translation.countDocuments(filter),
    Translation.countDocuments(approvable(filter)),
    kindStats(),
  ]);
  res.json({ items, total, page, limit, approvable: approvableCount, kinds, job: jobStatus(), aiKinds: AI_KINDS });
}));

// Ανά είδος: σύνολο, εγκεκριμένες, χωρίς μετάφραση (νέες), προς έγκριση (μεταφρασμένες, μη εγκεκριμένες)
async function kindStats() {
  const rows = await Translation.aggregate([{ $group: {
    _id: '$kind',
    total: { $sum: 1 },
    reviewed: { $sum: { $cond: ['$reviewed', 1, 0] } },
    untranslated: { $sum: { $cond: [{ $in: [{ $ifNull: ['$el', ''] }, ['']] }, 1, 0] } },
  } }]);
  return Object.fromEntries(rows.map((k) => [k._id, { total: k.total, reviewed: k.reviewed, untranslated: k.untranslated, toReview: k.total - k.reviewed - k.untranslated }]));
}

// Για την ένδειξη στο μενού
r.get('/summary', ah(async (req, res) => res.json({ kinds: await kindStats(), job: jobStatus() })));

// Μετάφραση με AI των νέων (χωρίς μετάφραση) ενός είδους — τρέχει στο παρασκήνιο
r.get('/ai-translate', (req, res) => res.json({ job: jobStatus() }));
r.post('/ai-translate', ah(async (req, res) => res.status(202).json({ job: startAiTranslate(String(req.body?.kind || '')) })));

// Έγκριση όλων όσων ταιριάζουν στα τρέχοντα φίλτρα (όλες οι σελίδες), με την τελική μετάφραση όπως είναι.
// body: { kind, status, q }. Επιστρέφει τα ids για αναίρεση.
r.post('/approve-all', ah(async (req, res) => {
  const filter = approvable(buildFilter(req.body || {}));
  const ids = (await Translation.find(filter).select('_id').lean()).map((t) => t._id);
  if (ids.length) await Translation.updateMany({ _id: { $in: ids } }, { $set: { reviewed: true } });
  invalidateTranslations();
  res.json({ approved: ids.length, ids });
}));

// Αναίρεση μαζικής έγκρισης: { ids }
r.post('/unapprove', ah(async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.slice(0, 20000) : [];
  const out = ids.length ? await Translation.updateMany({ _id: { $in: ids } }, { $set: { reviewed: false } }) : { modifiedCount: 0 };
  invalidateTranslations();
  res.json({ reverted: out.modifiedCount });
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
  if (t.reviewed && !t.el) return res.status(400).json({ error: 'Γράψε πρώτα μετάφραση για να εγκριθεί' });
  await t.save();
  invalidateTranslations(); // οι κατηγορίες δείχνουν αμέσως τη νέα μετάφραση
  res.json(t);
}));

export default r;
