// ProParts (ProDevelop) — https://proparts.prodevelop.de:7116
// Τι επιτρέπει ο λογαριασμός (έλεγχος 19/12/2026):
//   /vin/decode (δωρεάν), /vehicles/vin/{vin}, /parts/categories, /parts?categorySign=, /parts?tecDocGenericArticleNumbers=
//   403: μάρκες/μοντέλα/τύποι, assemblies.
// Οι κλήσεις οχήματος δέχονται μόνο country=de και γλώσσα de. Η χρέωση είναι μία ανά VIN.
import { cached } from '../models/ApiCache.js';
import VehicleCatalog from '../models/VehicleCatalog.js';

const BASE = (process.env.PROPARTS_BASE_URL || 'https://proparts.prodevelop.de:7116').replace(/\/$/, '');
const COUNTRY = 'de';
const HOUR = 3600_000;
const DAY = 24 * HOUR;

const httpError = (status, message) => Object.assign(new Error(message), { status });

// ---------- σύνδεση ----------
let session = null; // { token, expires }

async function getToken(force = false) {
  if (!force && session && session.expires > Date.now() + 30_000) return session.token;
  const username = process.env.PROPARTS_USERNAME;
  const password = process.env.PROPARTS_PASSWORD;
  if (!username || !password) throw httpError(500, 'Λείπουν τα PROPARTS_USERNAME / PROPARTS_PASSWORD στο .env');
  const res = await fetch(`${BASE}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) throw httpError(502, errorMessage(res.status, await res.text().catch(() => '')));
  const j = await res.json();
  const exp = j.expires ? Date.parse(j.expires) : NaN;
  session = { token: j.token, expires: Number.isFinite(exp) ? exp : Date.now() + 10 * 60_000 };
  return session.token;
}

/** Μήνυμα παρόχου χωρίς token/κωδικούς. */
function errorMessage(status, body) {
  let message = '';
  try {
    const d = JSON.parse(body);
    if (typeof d === 'string') message = d;
    else if (d && typeof d === 'object') {
      const parts = [d.message, d.detail, d.errorMessage, typeof d.error === 'string' && !d.message ? d.error : null, ...(Array.isArray(d.details) ? d.details : [])];
      message = parts.filter((x) => typeof x === 'string' && x.trim()).join(' — ');
    }
  } catch {
    if (!/[<>]/.test(body)) message = body.trim();
  }
  for (const s of [process.env.PROPARTS_PASSWORD, session?.token].filter(Boolean)) message = message.split(s).join('[απόκρυψη]');
  message = message.replace(/\bBearer\s+\S+/gi, 'Bearer [απόκρυψη]').replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/g, '[απόκρυψη]');
  return message ? `ProParts (HTTP ${status}): ${message.slice(0, 500)}` : `Σφάλμα ProParts (HTTP ${status})`;
}

async function raw(path, query = {}) {
  const url = new URL(BASE + path);
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined) continue;
    for (const item of [].concat(v)) url.searchParams.append(k, String(item));
  }
  const send = async (token) => fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Accept-Language': 'de' },
    signal: AbortSignal.timeout(180_000),
  });
  let res = await send(await getToken());
  if (res.status === 401) res = await send(await getToken(true));
  if (res.status === 204) return null;
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    if (res.status === 403 && /request limit/i.test(body)) {
      throw httpError(403, 'Εξαντλήθηκε το όριο αναζητήσεων VIN του λογαριασμού ProParts (Vin request limit reached). Χρειάζεται αύξηση ορίου από την ProDevelop.');
    }
    const msg = errorMessage(res.status, body);
    console.error('ProParts', res.status, path, msg);
    throw httpError(res.status === 403 || res.status === 400 ? res.status : 502, msg);
  }
  return res.json();
}

/** GET με cache στη βάση: ίδια κλήση = καμία νέα χρέωση/αναμονή. */
function ppGet(path, query, ttl = DAY) {
  const key = `pp:${path}?${new URLSearchParams(Object.entries(query || {}).flatMap(([k, v]) => [].concat(v).map((x) => [k, String(x)]))).toString()}`;
  return cached(key, ttl, () => raw(path, query));
}

// ---------- όχημα ----------
const year = (d) => (d ? Number(String(d).slice(0, 4)) || undefined : undefined);

/** «1,2 L - 51 kW/69 PS KAT» → { engine: '1.2', ccm, kw, hp } */
function parseEngine(text) {
  if (!text) return {};
  const l = text.match(/(\d+[,.]\d+)\s*L/i);
  const kw = text.match(/(\d+)\s*kW/i);
  const hp = text.match(/(\d+)\s*PS/i);
  const liters = l ? Number(l[1].replace(',', '.')) : undefined;
  return {
    engine: liters ? liters.toFixed(1) : undefined,
    ccm: liters ? Math.round(liters * 1000) : undefined,
    kw: kw ? Number(kw[1]) : undefined,
    hp: hp ? Number(hp[1]) : undefined,
  };
}

const FUEL = { Benzin: 'Βενζίνη', Diesel: 'Diesel', Elektro: 'Ηλεκτρικό', Hybrid: 'Υβριδικό', Gas: 'Αέριο', Erdgas: 'CNG', Autogas: 'LPG' };
const paint = (colors) => {
  const c = (colors || []).find((x) => /PAINT/i.test(x.type));
  if (!c?.value) return undefined;
  return (c.value.match(/\(([^)]+)\)/)?.[1] || c.value).trim();
};

function mapVehicle(v) {
  const td = v.technicalDetails || {};
  const equipment = (v.equipments || []).map((e) => ({ name: e.name, category: e.category?.name || 'Λοιπά', type: e.type, codes: e.manufacturerCodes || [] }));
  const engineEq = equipment.find((e) => e.type === 'VARIANT' && /^Motor$/i.test(e.category));
  const gearEq = equipment.find((e) => e.type === 'VARIANT' && /^Getriebe$/i.test(e.category));
  const fuelName = td.fuelTypes?.[0]?.name;
  const period = v.subType?.constructionPeriod || v.mainType?.constructionPeriod || {};
  return {
    make: v.manufacturer?.name,
    model: v.mainType?.name || v.mainTypeGroup?.name,
    variant: v.subType?.name,
    displayName: v.displayName,
    constructionDate: v.constructionDate,
    year: year(v.constructionDate),
    yearFrom: year(period.from),
    yearTo: year(period.until),
    ...parseEngine(engineEq?.name),
    engineCode: v.engineCode || v.engineCodes?.[0],
    engineCodes: v.engineCodes || [],
    fuel: fuelName ? FUEL[fuelName] || fuelName : undefined,
    bodyType: td.structureTypes?.[0]?.name,
    transmission: [td.transmissionTypes?.[0]?.name, gearEq?.name].filter(Boolean).join(' · ') || undefined,
    driveType: td.driveTypes?.[0]?.name,
    doors: td.doors?.[0],
    seats: td.seats?.[0],
    ktypes: v.ktypes || [],
    hsn: v.hsn || undefined,
    tsn: v.tsn || undefined,
    color: paint(v.colors),
    colors: (v.colors || []).map((c) => ({ name: c.name, value: c.value, code: c.manufacturerCode })),
    equipment,
    manufacturerEquipment: (v.manufacturerEquipments || []).map((e) => e.name).filter(Boolean),
  };
}

// ---------- κατάλογοι ----------
// Δεκάδες γενικών ειδών TecDoc που έχουν ελεγχθεί με τον λογαριασμό (από το VinPro).
// Το API απορρίπτει έναν μόνο αριθμό, γι' αυτό ζητάμε πάντα ολόκληρη δεκάδα.
export const TD_RANGES = [
  [10010, 10019], [10020, 10029], [10030, 10039], [10040, 10049], [10050, 10059], [10060, 10069], [10080, 10089],
  [10310, 10319], [10350, 10359], [10380, 10389], [10390, 10399], [10440, 10449], [10450, 10459], [10490, 10499],
  [10500, 10509], [10510, 10519], [10550, 10559], [10580, 10589],
  [10650, 10659], [10660, 10669], [10680, 10689], [10720, 10729], [10740, 10749], [10780, 10789], [10830, 10839],
  [10870, 10879], [10890, 10899], [10900, 10909], [10910, 10919], [10930, 10939], [10950, 10959],
  [11070, 11079], [11090, 11099], [11110, 11119],
  [11200, 11209], [11210, 11219], [11220, 11229], [11230, 11239], [11240, 11249], [11250, 11259], [11260, 11269],
  [11270, 11279], [11280, 11289], [11300, 11309], [11310, 11319], [11320, 11329], [11340, 11349], [11350, 11359],
  [11360, 11369], [11370, 11379], [11380, 11389], [11390, 11399], [11400, 11409], [11410, 11419], [11420, 11429],
  [11430, 11439], [11440, 11449], [11450, 11459], [11460, 11469], [11480, 11489], [11570, 11579], [11580, 11589],
  [11590, 11599], [11620, 11629], [11630, 11639], [11640, 11649], [11650, 11659], [11660, 11669], [11680, 11689],
  [11690, 11699], [11700, 11709], [11740, 11749], [11750, 11759], [11800, 11809], [11830, 11839], [11840, 11849],
  [12000, 12009], [12330, 12339], [12430, 12439], [12440, 12449], [12480, 12489], [12490, 12499], [12500, 12509],
  [12510, 12519], [12610, 12619], [12660, 12669], [12670, 12679], [12690, 12699], [12700, 12709], [12710, 12719],
  [12740, 12749], [12760, 12769], [12770, 12779],
];

// Ονόματα των 16 κατηγοριών OE (το API τα δίνει στα αγγλικά).
const OE_CATEGORY_EL = {
  airbag: 'Αερόσακοι', axle_chassis: 'Άξονες / Πλαίσιο', battery: 'Μπαταρία', bodywork: 'Αμάξωμα', brake_system: 'Φρένα',
  cable_kit: 'Καλωδιώσεις', control_unit: 'Εγκέφαλοι', drive: 'Μετάδοση κίνησης', engine: 'Κινητήρας', exhaust_system: 'Εξάτμιση',
  gearbox_clutch: 'Κιβώτιο / Συμπλέκτης', heating_air_conditioning: 'Θέρμανση / Κλιματισμός', interior: 'Εσωτερικό', light: 'Φωτισμός',
  other: 'Λοιπά', switches: 'Διακόπτες',
};

function normPart(p) {
  const ga = [], td = [];
  for (const o of p.origins || []) {
    if (o.genericArticle && !ga.some((g) => g.id === o.genericArticle.identifier)) ga.push({ id: o.genericArticle.identifier, name: o.genericArticle.name });
    const t = o.tecDocGenericArticle;
    if (t && !td.some((x) => x.n === t.number)) td.push({ n: t.number, name: t.name });
  }
  return { id: p.identifier, number: p.number, name: p.name, add: p.nameAddition || null, price: p.price || null, qty: p.amount ?? null, ga, td };
}

/** Τρέχει τις εργασίες με το πολύ `limit` ταυτόχρονα. */
async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

const byName = (a, b) => a.name.localeCompare(b.name, 'de');

async function fetchOe(vin, onProgress) {
  const cats = (await ppGet(`/vehicles/vin/${vin}/parts/categories`, { country: COUNTRY }, 7 * DAY)) || [];
  let done = 0;
  onProgress(0, cats.length);
  const lists = await pool(cats, 4, async (c) => {
    const list = (await ppGet(`/vehicles/vin/${vin}/parts`, { country: COUNTRY, categorySign: c.sign }, 7 * DAY)) || [];
    onProgress(++done, cats.length);
    return list;
  });
  const parts = new Map();
  const nodes = cats.map((c, k) => {
    const leaves = new Map();
    for (const rp of lists[k]) {
      const p = parts.get(rp.identifier) || normPart(rp);
      parts.set(p.id, p);
      const gas = p.ga.length ? p.ga : [{ id: `none-${c.sign}`, name: 'Χωρίς γενικό είδος' }];
      for (const g of gas) {
        const leaf = leaves.get(g.id) || { id: `ga:${g.id}`, name: g.name, parts: [] };
        if (!leaf.parts.includes(p.id)) leaf.parts.push(p.id);
        leaves.set(g.id, leaf);
      }
    }
    const children = [...leaves.values()].map((l) => ({ ...l, count: l.parts.length })).sort(byName);
    return { id: `oe:${c.sign}`, sign: c.sign, name: OE_CATEGORY_EL[c.sign] || c.name, nameOrig: c.name, count: lists[k].length, children };
  });
  return { nodes: nodes.sort(byName), parts: [...parts.values()] };
}

async function fetchTecdoc(vin, onProgress) {
  let done = 0;
  onProgress(0, TD_RANGES.length);
  const lists = await pool(TD_RANGES, 6, async ([a, b]) => {
    const nums = Array.from({ length: b - a + 1 }, (_, k) => a + k);
    const list = (await ppGet(`/vehicles/vin/${vin}/parts`, { country: COUNTRY, tecDocGenericArticleNumbers: nums }, 7 * DAY)) || [];
    onProgress(++done, TD_RANGES.length);
    return list;
  });
  // όλοι οι αριθμοί των εύρων, ώστε να φαίνονται και τα κενά είδη
  const nodes = new Map();
  for (const [a, b] of TD_RANGES) for (let n = a; n <= b; n++) nodes.set(n, { id: `td:${n}`, number: n, name: '', parts: [] });
  const parts = new Map();
  for (const rp of lists.flat()) {
    const p = parts.get(rp.identifier) || normPart(rp);
    parts.set(p.id, p);
    for (const t of p.td) {
      const node = nodes.get(t.n) || { id: `td:${t.n}`, number: t.n, name: '', parts: [] };
      if (!node.name) node.name = t.name;
      if (!node.parts.includes(p.id)) node.parts.push(p.id);
      nodes.set(t.n, node);
    }
  }
  const list = [...nodes.values()].map((n) => ({ ...n, count: n.parts.length })).sort((x, y) => x.number - y.number);
  return { nodes: list, parts: [...parts.values()] };
}

// μικρή μνήμη: η μαζική δημιουργία καταχωρήσεων ζητά κωδικούς για πολλά φύλλα στη σειρά
const memo = new Map(); // vehicleId -> { at, cat, leaves, byId }
async function oeCatalog(vehicle) {
  if (!vehicle.vin) throw httpError(409, 'Το γνήσιο δέντρο (OE) χρειάζεται VIN. Το όχημα καταχωρήθηκε από επιλογή μοντέλου.');
  const id = String(vehicle._id);
  const hit = memo.get(id);
  if (hit && Date.now() - hit.at < 30_000) return hit;
  const cat = await VehicleCatalog.findOne({ vehicle: vehicle._id, kind: 'oe', status: 'ready' }).lean();
  if (!cat) throw httpError(409, 'Το γνήσιο δέντρο (OE) δεν έχει φορτωθεί ακόμα για αυτό το όχημα.');
  const entry = {
    at: Date.now(),
    cat,
    leaves: new Map(cat.nodes.flatMap((n) => n.children).map((c) => [c.id, c])),
    byId: new Map(cat.parts.map((p) => [p.id, p])),
  };
  memo.set(id, entry);
  return entry;
}

export default {
  name: 'proparts',
  catalogs: ['oe', 'tecdoc'],

  /** Δωρεάν έλεγχος: μπορεί να ταυτοποιηθεί το VIN; */
  async checkVin(vin) {
    const d = await ppGet(`/vin/decode/${vin}`, { country: COUNTRY }, 7 * DAY);
    if (!d) throw httpError(502, 'Δεν ήταν δυνατή η αποκωδικοποίηση του VIN.');
    return {
      vin: d.vin || vin,
      valid: Boolean(d.valid),
      possible: d.vinRequestPossible || null, // POSSIBLE | PARTIALLY | NOT_POSSIBLE
      possibleFromYear: d.vinRequestPossibleFromYear ?? null,
      reason: d.vinRequestNotPossibleReason || null,
      manufacturers: (d.manufacturers || []).map((m) => m?.name).filter(Boolean),
      wmi: d.wmi || null,
      modelYearCode: d.modelYearCode || null,
      serialNumber: d.serialNumber || null,
    };
  },

  /** Ταυτοποίηση οχήματος (χρεώνει μία αναζήτηση VIN). */
  async decodeVin(vin) {
    const v = await ppGet(`/vehicles/vin/${vin}`, { country: COUNTRY }, 30 * DAY);
    if (!v) throw httpError(404, 'Δεν βρέθηκε όχημα για αυτό το VIN.');
    return { vehicleId: v.subType?.identifier || v.mainType?.identifier, vehicle: mapVehicle(v), raw: v };
  },

  async listMakes() { throw httpError(501, 'Η επιλογή οχήματος χωρίς VIN δεν επιτρέπεται στον λογαριασμό ProParts (θα γίνει μέσω CarKit24).'); },
  async listModels() { return this.listMakes(); },
  async listTypes() { return this.listMakes(); },
  async getVehicleType() { return this.listMakes(); },

  /** Φορτώνει κατάλογο ('oe' | 'tecdoc') για το VIN. */
  async fetchCatalog(kind, vin, onProgress = () => {}) {
    if (kind === 'oe') return fetchOe(vin, onProgress);
    if (kind === 'tecdoc') return fetchTecdoc(vin, onProgress);
    throw httpError(400, `Άγνωστος κατάλογος: ${kind}`);
  },

  /** Δέντρο επιλογής για τη δημιουργία καταχωρήσεων: κατηγορία OE → γενικό είδος. */
  async getCategories(vehicleId, vehicle) {
    const { cat } = await oeCatalog(vehicle);
    return cat.nodes.map((n) => ({ id: n.id, name: n.name, children: n.children.map((c) => ({ id: c.id, name: c.name })) }));
  },

  async getOemCodes(vehicleId, categoryId, vehicle) {
    const { leaves, byId } = await oeCatalog(vehicle);
    const leaf = leaves.get(categoryId);
    if (!leaf) return [];
    return leaf.parts.map((id) => byId.get(id)).filter(Boolean).map((p) => ({ code: p.number, brand: 'OE', name: p.name, price: p.price ?? null }));
  },
};
