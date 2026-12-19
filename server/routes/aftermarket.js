import { Router } from 'express';
import multer from 'multer';
import ExcelJS from 'exceljs';
import AftermarketPrice from '../models/AftermarketPrice.js';
import { normOem } from '../lib/priceRef.js';
import { ah } from '../lib/async.js';

const r = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 40 * 1024 * 1024, files: 1 } });
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// «12,50» / «1.234,50» / 12.5 → αριθμός
function toPrice(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'object' && v.result != null) return toPrice(v.result); // τύπος Excel
  let s = String(v).replace(/[€\s]/g, '');
  if (/,\d{1,4}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
const cellText = (v) => {
  if (v == null) return '';
  if (typeof v === 'object') return String(v.text ?? v.result ?? (v.richText ? v.richText.map((t) => t.text).join('') : '')).trim();
  return String(v).trim();
};

// Γραμμές [oem, amCode, price] από xlsx ή csv
async function readRows(file) {
  const name = file.originalname.toLowerCase();
  if (name.endsWith('.csv') || name.endsWith('.txt')) {
    const text = file.buffer.toString('utf8').replace(/^\uFEFF/, '');
    const first = text.split(/\r?\n/, 1)[0] || '';
    const sep = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
    return text.split(/\r?\n/).map((l) => l.split(sep).map((x) => x.replace(/^"|"$/g, '').trim()));
  }
  if (!name.endsWith('.xlsx')) throw Object.assign(new Error('Δεκτά αρχεία: .xlsx ή .csv (το παλιό .xls αποθήκευσέ το ως .xlsx)'), { status: 400 });
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(file.buffer);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const rows = [];
  ws.eachRow({ includeEmpty: false }, (row) => rows.push([1, 2, 3].map((i) => row.getCell(i).value)));
  return rows;
}

// Λίστα / αναζήτηση + στατιστικά
r.get('/', ah(async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  const page = Math.max(Number(req.query.page) || 1, 1);
  const q = String(req.query.q || '').trim().slice(0, 60);
  const filter = {};
  if (q) {
    const n = normOem(q);
    filter.$or = [...(n ? [{ oem: new RegExp(esc(n)) }] : []), { amCode: new RegExp(esc(q), 'i') }];
  }
  const [items, total, all, last] = await Promise.all([
    AftermarketPrice.find(filter).sort({ oem: 1, price: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    AftermarketPrice.countDocuments(filter),
    AftermarketPrice.estimatedDocumentCount(),
    AftermarketPrice.findOne({}, { file: 1, updatedAt: 1 }).sort({ updatedAt: -1 }).lean(),
  ]);
  res.json({ items, total, page, limit, stats: { rows: all, lastFile: last?.file, lastAt: last?.updatedAt } });
}));

// Import: multipart file=..., mode = merge (ενημέρωση/προσθήκη) | replace (σβήνει τον παλιό)
r.post('/import', upload.single('file'), ah(async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Δεν επιλέχθηκε αρχείο' });
  const mode = req.body?.mode === 'replace' ? 'replace' : 'merge';
  const rows = await readRows(req.file);
  const good = new Map();
  const bad = [];
  rows.forEach((r, i) => {
    const oemRaw = cellText(r[0]);
    const amCode = cellText(r[1]);
    const price = toPrice(r[2]);
    if (!oemRaw && !amCode && r[2] == null) return; // κενή γραμμή
    if (i === 0 && price == null) return; // επικεφαλίδα
    const oem = normOem(oemRaw);
    if (!oem || price == null || price < 0) { if (bad.length < 20) bad.push({ line: i + 1, values: [oemRaw, amCode, cellText(r[2])] }); return; }
    good.set(`${oem}\u0000${amCode}`, { oem, oemRaw, amCode, price: Math.round(price * 100) / 100 });
  });
  const list = [...good.values()];
  if (!list.length) return res.status(400).json({ error: 'Δεν βρέθηκαν έγκυρες γραμμές. Στήλες: 1η γνήσιος κωδικός, 2η κωδικός aftermarket, 3η τιμή λιανικής χωρίς ΦΠΑ.', bad });
  let removed = 0;
  if (mode === 'replace') removed = (await AftermarketPrice.deleteMany({})).deletedCount;
  let inserted = 0; let updated = 0;
  for (let s = 0; s < list.length; s += 2000) {
    const out = await AftermarketPrice.bulkWrite(list.slice(s, s + 2000).map((x) => ({
      updateOne: { filter: { oem: x.oem, amCode: x.amCode }, update: { $set: { ...x, file: req.file.originalname } }, upsert: true },
    })), { ordered: false });
    inserted += out.upsertedCount; updated += out.modifiedCount;
  }
  res.json({ mode, read: rows.length, valid: list.length, inserted, updated, removed, skipped: rows.length - list.length, bad });
}));

r.delete('/', ah(async (req, res) => res.json({ deleted: (await AftermarketPrice.deleteMany({})).deletedCount })));

export default r;
