import { Router } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import Part from '../models/Part.js';
import Vehicle from '../models/Vehicle.js';
import TitleTemplate from '../models/TitleTemplate.js';
import { buildContext, renderPattern } from '../lib/title.js';
import { rulesMap, engineForPart } from '../lib/categoryRules.js';
import { ah } from '../lib/async.js';
import { amLookup, oeLookup, summarize, normOem } from '../lib/priceRef.js';

const r = Router();
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || 'uploads');

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 15 * 1024 * 1024, files: 20 },
  fileFilter: (req, file, cb) => cb(null, /^image\//.test(file.mimetype)),
});

const EDITABLE = ['title', 'description', 'oemCodes', 'condition', 'price', 'cost', 'quantity', 'location', 'status', 'channels'];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

r.get('/', ah(async (req, res) => {
  const { q, status, vehicle, category, page = 1, limit = 50 } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (vehicle) filter.vehicle = vehicle;
  if (category) filter.categoryId = category;
  if (q && q.trim()) {
    // Κάθε λέξη πρέπει να ταιριάζει κάπου. Στους γνήσιους κωδικούς αγνοούνται κενά, τελείες, παύλες.
    filter.$and = q.trim().split(/\s+/).map((w) => {
      const rx = new RegExp(esc(w), 'i');
      const chars = [...w.replace(/[^\p{L}\p{N}]/gu, '')].map(esc);
      const loose = chars.length ? new RegExp(chars.join('[\\s./-]?'), 'i') : rx;
      return { $or: [{ title: rx }, { sku: rx }, { vin: rx }, { categoryName: rx }, { location: rx }, { oemCodes: loose }] };
    });
  }
  const lim = Math.min(Number(limit) || 50, 500);
  const [items, total] = await Promise.all([
    Part.find(filter).populate('vehicle', 'make model variant year yearFrom engine vin').sort({ createdAt: -1 }).skip((page - 1) * lim).limit(lim),
    Part.countDocuments(filter),
  ]);
  // τιμές αναφοράς (γνήσιο / aftermarket) για κάθε γραμμή
  const am = await amLookup(items.flatMap((p) => p.oemCodes || []));
  // παλιές καταχωρήσεις χωρίς αποθηκευμένη τιμή γνησίου: από τον κατάλογο OE του οχήματος
  const old = new Map();
  for (const p of items) if (!p.oePrices?.length && p.oemCodes?.length && p.vehicle) {
    const vid = String(p.vehicle._id || p.vehicle);
    if (!old.has(vid)) old.set(vid, []);
    old.get(vid).push(...p.oemCodes);
  }
  const oeByVehicle = new Map(await Promise.all([...old].map(async ([vid, codes]) => [vid, await oeLookup(vid, codes)])));
  res.json({
    items: items.map((p) => {
      const j = p.toJSON();
      const cat = oeByVehicle.get(String(p.vehicle?._id || p.vehicle));
      if (cat) j.oePrices = (p.oemCodes || []).map((code) => ({ code, price: cat.get(normOem(code)) })).filter((x) => x.price != null);
      return { ...j, ref: summarize(j, am) };
    }),
    total, page: Number(page), limit: lim,
  });
}));

// Τιμές αναφοράς ανά γνήσιο κωδικό: τιμή γνησίου (κατάλογος API) και aftermarket (τιμοκατάλογος)
r.get('/:id/prices', ah(async (req, res) => {
  const p = await Part.findById(req.params.id);
  if (!p) return res.status(404).json({ error: 'Δεν βρέθηκε' });
  const codes = p.oemCodes || [];
  const [am, oeCat] = await Promise.all([amLookup(codes), oeLookup(p.vehicle, codes)]);
  const stored = new Map((p.oePrices || []).map((x) => [normOem(x.code), x.price]));
  const rows = codes.map((code) => {
    const k = normOem(code);
    return { code, oe: stored.get(k) ?? oeCat.get(k) ?? null, am: am.get(k) || [] };
  });
  const oe = rows.filter((r) => r.oe != null).sort((a, b) => a.oe - b.oe)[0];
  const amBest = rows.flatMap((r) => r.am.map((x) => ({ ...x, oem: r.code }))).sort((a, b) => a.price - b.price)[0];
  res.json({ rows, best: { oe: oe ? { price: oe.oe, code: oe.code } : null, am: amBest || null } });
}));

// Μαζική ενημέρωση: { ids: [], set: { status, price, channels, ... } }
r.patch('/bulk', ah(async (req, res) => {
  const { ids = [], set = {} } = req.body || {};
  const upd = pick(set, EDITABLE);
  const out = await Part.updateMany({ _id: { $in: ids } }, { $set: upd });
  res.json({ modified: out.modifiedCount });
}));

r.post('/bulk-delete', ah(async (req, res) => {
  const { ids = [] } = req.body || {};
  const parts = await Part.find({ _id: { $in: ids } });
  for (const p of parts) for (const ph of p.photos) await fs.rm(path.join(UPLOAD_DIR, ph.file), { force: true });
  const out = await Part.deleteMany({ _id: { $in: ids } });
  res.json({ deleted: out.deletedCount });
}));

r.get('/:id', ah(async (req, res) => {
  const p = await Part.findById(req.params.id).populate('vehicle', '-categories -provider.raw');
  if (!p) return res.status(404).json({ error: 'Δεν βρέθηκε' });
  res.json(p);
}));

r.patch('/:id', ah(async (req, res) => {
  const p = await Part.findByIdAndUpdate(req.params.id, pick(req.body, EDITABLE), { new: true, runValidators: true }).populate('vehicle', '-categories -provider.raw');
  res.json(p);
}));

// Ξαναφτιάχνει τον τίτλο από πρότυπο
r.post('/:id/retitle', ah(async (req, res) => {
  const p = await Part.findById(req.params.id);
  const v = await Vehicle.findById(p.vehicle);
  const tpl = (req.body?.templateId && (await TitleTemplate.findById(req.body.templateId))) || (await TitleTemplate.findOne({ isDefault: true }));
  const ctx = buildContext({ vehicle: v, part: p, engine: engineForPart(await rulesMap(), v, p) });
  p.title = renderPattern(tpl?.pattern || '{category} {make} {model} {year} {engine}', ctx);
  if (tpl?.descriptionPattern) p.description = renderPattern(tpl.descriptionPattern, ctx);
  await p.save();
  res.json(p);
}));

r.delete('/:id', ah(async (req, res) => {
  const p = await Part.findByIdAndDelete(req.params.id);
  if (p) for (const ph of p.photos) await fs.rm(path.join(UPLOAD_DIR, ph.file), { force: true });
  res.json({ ok: true });
}));

r.post('/:id/photos', upload.array('photos', 20), ah(async (req, res) => {
  const p = await Part.findById(req.params.id);
  if (!p) return res.status(404).json({ error: 'Δεν βρέθηκε' });
  let order = p.photos.length;
  for (const f of req.files || []) p.photos.push({ file: f.filename, originalName: f.originalname, order: order++ });
  await p.save();
  res.json(p.photos);
}));

// Αλλαγή σειράς: { order: [photoId, ...] }
r.put('/:id/photos/order', ah(async (req, res) => {
  const p = await Part.findById(req.params.id);
  const order = req.body?.order || [];
  p.photos.forEach((ph) => { const i = order.indexOf(ph._id.toString()); ph.order = i < 0 ? 999 : i; });
  p.photos.sort((a, b) => a.order - b.order);
  await p.save();
  res.json(p.photos);
}));

r.delete('/:id/photos/:photoId', ah(async (req, res) => {
  const p = await Part.findById(req.params.id);
  const ph = p.photos.id(req.params.photoId);
  if (ph) {
    await fs.rm(path.join(UPLOAD_DIR, ph.file), { force: true });
    ph.deleteOne();
    await p.save();
  }
  res.json(p.photos);
}));

export default r;
