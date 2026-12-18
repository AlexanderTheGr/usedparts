import { Router } from 'express';
import Vehicle from '../models/Vehicle.js';
import Part from '../models/Part.js';
import TitleTemplate from '../models/TitleTemplate.js';
import { nextSeq } from '../models/Counter.js';
import { getProvider } from '../providers/index.js';
import { buildContext, renderPattern } from '../lib/title.js';
import { ah } from '../lib/async.js';
import { normalizeVin, validateVin } from '../lib/vin.js';

const r = Router();

const EDITABLE = ['vin', 'color', 'mileage', 'registration', 'stockNo', 'notes', 'status', 'year', 'make', 'model', 'variant', 'engine', 'engineCode', 'fuel', 'kw', 'hp', 'ccm', 'bodyType'];
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

r.get('/', ah(async (req, res) => {
  const { q, status } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ vin: rx }, { make: rx }, { model: rx }, { stockNo: rx }, { registration: rx }];
  }
  const vehicles = await Vehicle.find(filter).select('-categories -provider.raw').sort({ createdAt: -1 }).limit(200).lean();
  const counts = await Part.aggregate([
    { $match: { vehicle: { $in: vehicles.map((v) => v._id) } } },
    { $group: { _id: '$vehicle', n: { $sum: 1 }, value: { $sum: { $ifNull: ['$price', 0] } } } },
  ]);
  const cm = Object.fromEntries(counts.map((c) => [c._id.toString(), c]));
  res.json(vehicles.map((v) => ({ ...v, partsCount: cm[v._id.toString()]?.n || 0, partsValue: cm[v._id.toString()]?.value || 0 })));
}));

// Δημιουργία: { vin } ή { vehicleId (τύπος provider), ...στοιχεία }
r.post('/', ah(async (req, res) => {
  const p = getProvider();
  const body = req.body || {};
  let data;
  if (body.vin) {
    const vin = normalizeVin(body.vin);
    const bad = validateVin(vin);
    if (bad) return res.status(400).json({ error: bad });
    const existing = await Vehicle.findOne({ vin });
    if (existing) return res.status(409).json({ error: 'Υπάρχει ήδη όχημα με αυτό το VIN', vehicle: existing });
    const dec = await p.decodeVin(vin);
    data = { source: 'vin', vin, ...dec.vehicle, provider: { name: p.name, vehicleId: dec.vehicleId, raw: dec.raw } };
  } else if (body.vehicleId) {
    const t = await p.getVehicleType(body.vehicleId);
    if (!t) return res.status(404).json({ error: 'Δεν βρέθηκε τύπος οχήματος' });
    data = { source: 'manual', ...t, provider: { name: p.name, vehicleId: body.vehicleId } };
  } else {
    return res.status(400).json({ error: 'Δώσε vin ή vehicleId' });
  }
  const { vin: _vin, ...extra } = pick(body, EDITABLE); // το VIN το ορίζει μόνο ο κλάδος vin
  Object.assign(data, extra);
  const v = await Vehicle.create(data);
  res.status(201).json(v);
}));

r.get('/:id', ah(async (req, res) => {
  const v = await Vehicle.findById(req.params.id).select('-categories');
  if (!v) return res.status(404).json({ error: 'Δεν βρέθηκε' });
  res.json(v);
}));

r.patch('/:id', ah(async (req, res) => {
  const set = pick(req.body, EDITABLE);
  const update = { $set: set };
  if ('vin' in set) {
    set.vin = normalizeVin(set.vin);
    if (!set.vin) { delete set.vin; update.$unset = { vin: 1 }; } // κενό = χωρίς VIN (sparse unique)
    else { const bad = validateVin(set.vin); if (bad) return res.status(400).json({ error: bad }); }
  }
  const v = await Vehicle.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true }).select('-categories');
  if (!v) return res.status(404).json({ error: 'Δεν βρέθηκε' });
  if ('vin' in req.body) await Part.updateMany({ vehicle: v._id }, v.vin ? { $set: { vin: v.vin } } : { $unset: { vin: 1 } });
  res.json(v);
}));

r.delete('/:id', ah(async (req, res) => {
  const n = await Part.countDocuments({ vehicle: req.params.id });
  if (n) return res.status(409).json({ error: `Το όχημα έχει ${n} ανταλλακτικά` });
  await Vehicle.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
}));

// Δέντρο κατηγοριών (cache στο όχημα). ?refresh=1 για νέα ανάκτηση.
r.get('/:id/categories', ah(async (req, res) => {
  const v = await Vehicle.findById(req.params.id);
  if (!v) return res.status(404).json({ error: 'Δεν βρέθηκε' });
  if (!v.categories || req.query.refresh) {
    v.categories = await getProvider().getCategories(v.provider.vehicleId, v);
    v.categoriesFetchedAt = new Date();
    await v.save();
  }
  // σημείωσε ποιες κατηγορίες έχουν ήδη καταχώρηση
  const existing = await Part.distinct('categoryId', { vehicle: v._id });
  res.json({ categories: v.categories, existing, fetchedAt: v.categoriesFetchedAt });
}));

r.get('/:id/categories/:catId/oem', ah(async (req, res) => {
  const v = await Vehicle.findById(req.params.id).select('provider');
  res.json(await getProvider().getOemCodes(v.provider.vehicleId, req.params.catId));
}));

// Μαζική δημιουργία ανταλλακτικών από επιλεγμένες κατηγορίες
// body: { categories: [{ id, name, path }], templateId?, price?, condition?, location?, status?, fetchOem?: true }
// Κατηγορίες που έχουν ήδη καταχώρηση για το όχημα παραλείπονται. Απάντηση: { created: [...], skipped }
r.post('/:id/parts', ah(async (req, res) => {
  const v = await Vehicle.findById(req.params.id);
  if (!v) return res.status(404).json({ error: 'Δεν βρέθηκε' });
  const { templateId, price, condition, location, status = 'draft', fetchOem = true } = req.body || {};
  const requested = req.body?.categories || [];
  if (!requested.length) return res.status(400).json({ error: 'Δεν επιλέχθηκαν κατηγορίες' });
  const taken = new Set((await Part.distinct('categoryId', { vehicle: v._id })).map(String));
  const categories = [];
  for (const c of requested) {
    const cid = String(c?.id ?? '');
    if (!cid || taken.has(cid)) continue;
    taken.add(cid);
    categories.push(c);
  }
  const skipped = requested.length - categories.length;
  if (!categories.length) return res.json({ created: [], skipped });

  const tpl = (templateId && (await TitleTemplate.findById(templateId))) || (await TitleTemplate.findOne({ isDefault: true }));
  const pattern = tpl?.pattern || '{category} {make} {model} {year} {engine}';
  const p = getProvider();
  const last = await nextSeq('part', categories.length);
  let seq = last - categories.length;

  const docs = [];
  for (const c of categories) {
    seq += 1;
    let oemCodes = [];
    if (fetchOem) {
      try { oemCodes = (await p.getOemCodes(v.provider.vehicleId, c.id)).map((o) => o.code); } catch { /* συνεχίζουμε */ }
    }
    const part = { sku: `P${String(seq).padStart(6, '0')}`, categoryId: c.id, categoryName: c.name, categoryPath: c.path || [], oemCodes };
    const ctx = buildContext({ vehicle: v, part });
    docs.push({
      ...part,
      vehicle: v._id,
      vin: v.vin,
      title: renderPattern(pattern, ctx),
      description: tpl?.descriptionPattern ? renderPattern(tpl.descriptionPattern, ctx) : undefined,
      price: price ?? undefined,
      condition: condition || undefined,
      location: location || undefined,
      status,
    });
  }
  const created = await Part.insertMany(docs);
  if (v.status === 'in_stock') { v.status = 'dismantling'; await v.save(); }
  res.status(201).json({ created, skipped });
}));

export default r;
