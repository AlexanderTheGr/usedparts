import { Router } from 'express';
import Vehicle from '../models/Vehicle.js';
import Part from '../models/Part.js';
import VehicleCatalog from '../models/VehicleCatalog.js';
import TitleTemplate from '../models/TitleTemplate.js';
import { nextSeq } from '../models/Counter.js';
import { getProvider, getSelectionProvider } from '../providers/index.js';
import { carkit24Configured, graphicGroups, graphic } from '../providers/carkit24.js';
import { modelTree } from '../lib/modelTree.js';
import { buildContext, renderPattern } from '../lib/title.js';
import { ah } from '../lib/async.js';
import { normalizeVin, validateVin } from '../lib/vin.js';
import { translationMap, tr, trTree, registerNames } from '../lib/i18n.js';
import { rulesMap, engineForPart } from '../lib/categoryRules.js';

const r = Router();

const EDITABLE = ['vin', 'color', 'mileage', 'kteoMileage', 'registration', 'stockNo', 'notes', 'status', 'year', 'make', 'model', 'variant', 'engine', 'engineCode', 'fuel', 'kw', 'hp', 'ccm', 'bodyType'];
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));

r.get('/', ah(async (req, res) => {
  const { q, status } = req.query;
  const filter = {};
  if (status) filter.status = status;
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ vin: rx }, { make: rx }, { model: rx }, { stockNo: rx }, { registration: rx }];
  }
  const vehicles = await Vehicle.find(filter).select('-categories -provider.raw -equipment -manufacturerEquipment -colors -searches').sort({ createdAt: -1 }).limit(200).lean();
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
    // δωρεάν έλεγχος πριν τη χρεωμένη ταυτοποίηση
    if (p.checkVin) {
      const chk = await p.checkVin(vin);
      if (!chk.valid || chk.possible === 'NOT_POSSIBLE') {
        return res.status(422).json({ error: `Το VIN δεν μπορεί να ταυτοποιηθεί${chk.reason ? `: ${chk.reason}` : ''}`, check: chk });
      }
    }
    const dec = await p.decodeVin(vin);
    data = { source: 'vin', vin, ...dec.vehicle, provider: { name: p.name, vehicleId: dec.vehicleId, raw: dec.raw } };
  } else if (body.vehicleId) {
    // επιλογή χωρίς VIN: { vehicleId (έκδοση), makeId, groupId, modelId }
    const sp = getSelectionProvider();
    const t = await sp.getVehicleType(body.vehicleId, { makeId: body.makeId, groupId: body.groupId, modelId: body.modelId });
    if (!t) return res.status(404).json({ error: 'Δεν βρέθηκε τύπος οχήματος' });
    const { selection, ...fields } = t;
    data = { source: 'manual', ...fields, provider: { name: sp.name, vehicleId: body.vehicleId, raw: selection ? { selection } : undefined } };
  } else {
    return res.status(400).json({ error: 'Δώσε vin ή vehicleId' });
  }
  const { vin: _vin, ...extra } = pick(body, EDITABLE); // το VIN το ορίζει μόνο ο κλάδος vin
  Object.assign(data, extra);
  const v = await Vehicle.create(data);
  // το γνήσιο δέντρο φορτώνεται αμέσως στο παρασκήνιο (η χρέωση είναι ανά VIN, όχι ανά κλήση)
  if (v.vin && p.catalogs?.includes('oe')) startCatalog(v, 'oe').catch(() => {});
  res.status(201).json(v);
}));

r.get('/:id', ah(async (req, res) => {
  const doc = await Vehicle.findById(req.params.id).select('-categories -provider.raw');
  if (!doc) return res.status(404).json({ error: 'Δεν βρέθηκε' });
  res.json(await withEquipmentEl(doc.toJSON()));
}));

// Εξοπλισμός στα ελληνικά (εγκεκριμένες μεταφράσεις, kind: equipment). Τα νέα κείμενα μπαίνουν «προς μετάφραση».
async function withEquipmentEl(v) {
  const eq = v.equipment || [];
  if (!eq.length && !v.colors?.length && !v.manufacturerEquipment?.length) return v;
  registerNames('equipment', [
    ...eq.flatMap((e) => [e.name, e.category]),
    ...(v.colors || []).map((c) => c.name),
    ...(v.manufacturerEquipment || []),
  ]);
  const map = await translationMap(['equipment']);
  const t = (s) => tr(map, s);
  return {
    ...v,
    equipment: eq.map((e) => { const n = t(e.name); const c = t(e.category); return { ...e, name: n.name, nameOrig: n.nameOrig, missing: n.missing, category: c.name, categoryOrig: c.nameOrig }; }),
    colors: (v.colors || []).map((c) => { const n = t(c.name); return { ...c, name: n.name, nameOrig: n.nameOrig }; }),
    manufacturerEquipment: (v.manufacturerEquipment || []).map((x) => t(x).name),
  };
}

r.patch('/:id', ah(async (req, res) => {
  const set = pick(req.body, EDITABLE);
  const update = { $set: set };
  if ('vin' in set) {
    set.vin = normalizeVin(set.vin);
    if (!set.vin) { delete set.vin; update.$unset = { vin: 1 }; } // κενό = χωρίς VIN (sparse unique)
    else { const bad = validateVin(set.vin); if (bad) return res.status(400).json({ error: bad }); }
  }
  const v = await Vehicle.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true }).select('-categories -provider.raw');
  if (!v) return res.status(404).json({ error: 'Δεν βρέθηκε' });
  if ('vin' in req.body) await Part.updateMany({ vehicle: v._id }, v.vin ? { $set: { vin: v.vin } } : { $unset: { vin: 1 } });
  res.json(v);
}));

r.delete('/:id', ah(async (req, res) => {
  const n = await Part.countDocuments({ vehicle: req.params.id });
  if (n) return res.status(409).json({ error: `Το όχημα έχει ${n} ανταλλακτικά` });
  await Vehicle.findByIdAndDelete(req.params.id);
  await VehicleCatalog.deleteMany({ vehicle: req.params.id });
  res.json({ ok: true });
}));

// ---------- Δέντρα ανταλλακτικών (OE / TecDoc) από τον provider ----------
const running = new Map(); // `${vehicleId}:${kind}` -> Promise
const STALE_MS = 15 * 60_000; // «loading» που έμεινε από επανεκκίνηση server

async function startCatalog(v, kind) {
  const p = getProvider();
  if (!p.catalogs?.includes(kind)) throw Object.assign(new Error(`Ο provider ${p.name} δεν δίνει δέντρο ${kind}`), { status: 400 });
  if (!v.vin) throw Object.assign(new Error('Το δέντρο ανταλλακτικών χρειάζεται VIN'), { status: 400 });
  const key = `${v._id}:${kind}`;
  if (running.has(key)) return;
  await VehicleCatalog.updateOne(
    { vehicle: v._id, kind },
    { $set: { provider: p.name, status: 'loading', error: null, progress: { done: 0, total: 0 }, startedAt: new Date() } },
    { upsert: true }
  );
  let last = 0;
  const onProgress = (done, total) => {
    if (Date.now() - last < 700 && done < total) return; // όχι εγγραφή σε κάθε κλήση
    last = Date.now();
    VehicleCatalog.updateOne({ vehicle: v._id, kind }, { $set: { progress: { done, total } } }).catch(() => {});
  };
  const job = p.fetchCatalog(kind, v.vin, onProgress)
    .then(async ({ nodes, parts }) => {
      await VehicleCatalog.updateOne({ vehicle: v._id, kind }, { $set: { status: 'ready', nodes, parts, fetchedAt: new Date(), progress: { done: 1, total: 1 } } });
      if (kind === 'oe') await Vehicle.updateOne({ _id: v._id }, { $unset: { categories: 1, categoriesFetchedAt: 1 } }); // ξαναχτίζεται από το νέο δέντρο
    })
    .catch(async (e) => {
      console.error('catalog', kind, v.vin, e.message);
      await VehicleCatalog.updateOne({ vehicle: v._id, kind }, { $set: { status: 'error', error: e.message } });
    })
    .finally(() => running.delete(key));
  running.set(key, job);
}

r.get('/:id/catalog/:kind', ah(async (req, res) => {
  const cat = await VehicleCatalog.findOne({ vehicle: req.params.id, kind: req.params.kind }).lean();
  const supported = getProvider().catalogs?.includes(req.params.kind) || false;
  if (!cat) return res.json({ status: 'none', supported });
  if (cat.status === 'loading' && !running.has(`${req.params.id}:${req.params.kind}`) && Date.now() - new Date(cat.startedAt) > STALE_MS) {
    cat.status = 'error';
    cat.error = 'Η φόρτωση διακόπηκε. Δοκίμασε ξανά.';
  }
  if (cat.nodes) {
    // ελληνικά ονόματα από τις μεταφράσεις (το γερμανικό μένει στο nameOrig)
    const map = await translationMap();
    const { nodes, stats, names } = trTree(map, cat.nodes);
    registerNames('article', [...names, ...(cat.parts || []).flatMap((p) => [p.name, ...(p.ga || []).map((g) => g.name), ...(p.td || []).map((t) => t.name)])]);
    cat.nodes = nodes;
    cat.translation = { total: stats.total, translated: stats.translated };
    if (cat.parts) {
      cat.parts = cat.parts.map((p) => ({
        ...p,
        ...tr(map, p.name),
        ga: (p.ga || []).map((g) => ({ ...g, name: tr(map, g.name).name })),
        td: (p.td || []).map((t) => ({ ...t, name: tr(map, t.name).name })),
      }));
    }
  }
  res.json({ ...cat, supported });
}));

// body: { refresh?: true } — refresh αγνοεί ό,τι υπάρχει ήδη έτοιμο
r.post('/:id/catalog/:kind/load', ah(async (req, res) => {
  const v = await Vehicle.findById(req.params.id).select('vin source');
  if (!v) return res.status(404).json({ error: 'Δεν βρέθηκε' });
  // όχημα που δεν ταυτοποιήθηκε με VIN: η φόρτωση θα χρεώσει νέο VIN, άρα θέλει ρητή επιβεβαίωση
  if (v.source !== 'vin' && !req.body?.confirmCharge) {
    return res.status(409).json({ error: 'Η φόρτωση θα χρεώσει μία αναζήτηση VIN.', needsConfirm: true });
  }
  const cur = await VehicleCatalog.findOne({ vehicle: v._id, kind: req.params.kind }).select('status').lean();
  if (cur?.status === 'ready' && !req.body?.refresh) return res.json({ status: 'ready' });
  await startCatalog(v, req.params.kind);
  res.status(202).json({ status: 'loading' });
}));

// --- Σχέδια CarKit24 και δέντρο μοντέλου (χωρίς αποθήκευση σχεδίων) ---
// Κωδικοί OE στα σχέδια μόνο για οχήματα που ταυτοποιήθηκαν με VIN (ήδη πληρωμένο VIN).
// Όχημα από επιλογή μοντέλου: σχέδια χωρίς κωδικούς, ακόμα κι αν γράφτηκε VIN αργότερα (για να μη χρεωθεί νέο VIN).
async function modelVehicle(id) {
  const v = await Vehicle.findById(id).select('vin source provider.raw.mainType.identifier provider.raw.selection.mainTypeId').lean();
  if (!v) throw Object.assign(new Error('Δεν βρέθηκε'), { status: 404 });
  const mainTypeId = v.provider?.raw?.mainType?.identifier || v.provider?.raw?.selection?.mainTypeId;
  if (!mainTypeId) throw Object.assign(new Error('Δεν είναι γνωστό το μοντέλο (mainType) του οχήματος.'), { status: 409 });
  return { vin: v.source === 'vin' ? v.vin : null, mainTypeId };
}
async function graphicsVehicle(id) {
  if (!carkit24Configured()) throw Object.assign(new Error('Η CarKit24 δεν είναι ρυθμισμένη (.env)'), { status: 501 });
  return modelVehicle(id);
}

// Δέντρο ανταλλακτικών του μοντέλου από το αρχείο μοντέλων (καμία κλήση API)
r.get('/:id/model-tree', ah(async (req, res) => {
  const { mainTypeId } = await modelVehicle(req.params.id);
  res.json({ mainTypeId, ...(await modelTree(mainTypeId)) });
}));

// Καταγραφή ό,τι άνοιξε ο χρήστης (είδος από το δέντρο ή εξάρτημα από σχέδιο). Κρατιούνται οι τελευταίες 200.
const clip = (x, n = 200) => (x == null ? undefined : String(x).slice(0, n));
r.get('/:id/searches', ah(async (req, res) => {
  const v = await Vehicle.findById(req.params.id).select('searches').lean();
  if (!v) return res.status(404).json({ error: 'Δεν βρέθηκε' });
  res.json([...(v.searches || [])].reverse());
}));
r.post('/:id/searches', ah(async (req, res) => {
  const b = req.body || {};
  if (!['article', 'graphic'].includes(b.kind) || !b.ref) return res.status(400).json({ error: 'Μη έγκυρη αναζήτηση' });
  const item = { kind: b.kind, ref: clip(b.ref, 80), name: clip(b.name), group: clip(b.group, 40), groupName: clip(b.groupName), at: new Date() };
  const v = await Vehicle.findById(req.params.id).select('searches');
  if (!v) return res.status(404).json({ error: 'Δεν βρέθηκε' });
  // ίδιο είδος ξανά → μετακινείται στην κορυφή αντί για διπλή εγγραφή
  const rest = (v.searches || []).filter((s) => !(s.kind === item.kind && s.ref === item.ref && s.group === item.group));
  v.searches = [...rest, item].slice(-200);
  await v.save();
  res.status(201).json(item);
}));
r.get('/:id/graphics', ah(async (req, res) => {
  const { vin, mainTypeId } = await graphicsVehicle(req.params.id);
  // ελληνικά ονόματα σχεδίων (εγκεκριμένες μεταφράσεις), ταξινόμηση με το όνομα που φαίνεται
  const map = await translationMap();
  const raw = await graphicGroups(vin, mainTypeId);
  registerNames('group', raw.map((g) => g.name));
  const groups = raw.map((g) => ({ ...g, ...tr(map, g.name) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'el', { numeric: true }));
  res.json({ groups });
}));
r.get('/:id/graphics/:groupId', ah(async (req, res) => {
  const { vin } = await graphicsVehicle(req.params.id);
  const g = await graphic(vin, req.params.groupId);
  registerNames('article', (g.parts || []).flatMap((p) => [p.name, p.genericName]));
  const map = await translationMap();
  res.json({
    ...g,
    parts: (g.parts || []).map((p) => ({ ...p, ...tr(map, p.name), genericName: p.genericName ? tr(map, p.genericName).name : p.genericName })),
  });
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
  // ελληνικά ονόματα από τις μεταφράσεις· stats/missing για να φαίνονται οι ελλείψεις
  const { nodes, stats, names } = trTree(await translationMap(), v.categories);
  registerNames('article', names);
  res.json({ categories: nodes, existing, fetchedAt: v.categoriesFetchedAt, translation: stats });
}));

r.get('/:id/categories/:catId/oem', ah(async (req, res) => {
  const v = await Vehicle.findById(req.params.id).select('provider vin');
  if (!v) return res.status(404).json({ error: 'Δεν βρέθηκε' });
  res.json(await getProvider().getOemCodes(v.provider?.vehicleId, req.params.catId, v));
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
  const rules = await rulesMap();
  const p = getProvider();
  const last = await nextSeq('part', categories.length);
  let seq = last - categories.length;

  const docs = [];
  for (const c of categories) {
    seq += 1;
    let oemCodes = [];
    let oePrices;
    if (fetchOem) {
      try {
        const list = await p.getOemCodes(v.provider?.vehicleId, c.id, v);
        oemCodes = list.map((o) => o.code);
        const withPrice = list.filter((o) => o.price != null).map((o) => ({ code: o.code, price: o.price }));
        if (withPrice.length) oePrices = withPrice;
      } catch { /* συνεχίζουμε */ }
    }
    const part = { sku: `P${String(seq).padStart(6, '0')}`, categoryId: c.id, categoryName: c.name, categoryPath: c.path || [], oemCodes, oePrices };
    const ctx = buildContext({ vehicle: v, part, engine: engineForPart(rules, v, part) });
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
