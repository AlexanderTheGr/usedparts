// CarKit24 (ProDevelop) — επιλογή οχήματος χωρίς VIN: μάρκα → σειρά → μοντέλο → έκδοση.
// Σύνδεση με header X-API-KEY. Οι λίστες είναι σταθερές, οπότε κρατιούνται στη βάση για 7 ημέρες.
// Τα identifiers (π.χ. mainType PHWTE1GUR8) είναι κοινά με την ProParts.
import { cached } from '../models/ApiCache.js';

const DAY = 24 * 3600_000;
const ID = /^[A-Za-z0-9]{1,40}$/;
const httpError = (status, message) => Object.assign(new Error(message), { status });

const base = () => (process.env.CARKIT24_BASE_URL || '').replace(/\/$/, '');
export const carkit24Configured = () => Boolean(process.env.CARKIT24_API_KEY && base());

async function raw(path) {
  if (!carkit24Configured()) throw httpError(500, 'Λείπουν τα CARKIT24_API_KEY / CARKIT24_BASE_URL στο .env');
  const res = await fetch(base() + path, {
    headers: { 'X-API-KEY': process.env.CARKIT24_API_KEY, Accept: 'application/json' },
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    const txt = (await res.text().catch(() => '')).split(process.env.CARKIT24_API_KEY).join('[απόκρυψη]');
    console.error('CarKit24', res.status, path, txt.slice(0, 300));
    if (res.status === 401 || res.status === 403) throw httpError(502, 'Η CarKit24 αρνήθηκε την πρόσβαση (έλεγξε το CARKIT24_API_KEY).');
    if (res.status === 404) throw httpError(404, 'Δεν βρέθηκαν δεδομένα στην CarKit24.');
    throw httpError(502, `Σφάλμα CarKit24 (HTTP ${res.status})`);
  }
  return res.json();
}

const ckGet = (path, ttl = 7 * DAY) => cached(`ck:${path}`, ttl, () => raw(path));
const checkId = (id, what) => {
  if (!ID.test(String(id || ''))) throw httpError(400, `Μη έγκυρο ${what}`);
  return id;
};

// «500 (150) Cabrio(ab 06/2009)» → { name: '500 (150) Cabrio', yearFrom: 2009, yearTo: undefined }
// «500L (351) Living(07/2013 bis 12/2017)» → { …, yearFrom: 2013, yearTo: 2017 }
function splitPeriod(name = '') {
  const m = name.match(/^(.*?)\s*\((?:ab\s+(\d{2})\/(\d{4})|(\d{2})\/(\d{4})\s+bis\s+(\d{2})\/(\d{4}))\)\s*$/i);
  if (!m) return { name: name.trim() };
  return m[2] ? { name: m[1].trim(), yearFrom: Number(m[3]) } : { name: m[1].trim(), yearFrom: Number(m[5]), yearTo: Number(m[7]) };
}
// «07/2007-» ή «07/2007-12/2014»
function periodYears(p = '') {
  const m = String(p).match(/(\d{2})\/(\d{4})\s*-\s*(?:(\d{2})\/(\d{4}))?/);
  return m ? { yearFrom: Number(m[2]), yearTo: m[4] ? Number(m[4]) : undefined } : {};
}

function mapSubType(s) {
  const per = periodYears(s.constructionPeriodIdentifier);
  return {
    id: s.identifier,
    name: s.name,
    detailName: s.detailName || undefined,
    period: s.constructionPeriodIdentifier || undefined,
    ...per,
    engine: s.liters ? Number(s.liters).toFixed(1) : undefined,
    ccm: s.liters ? Math.round(s.liters * 1000) : undefined,
    kw: s.kw ?? undefined,
    hp: s.ps ?? undefined,
    engineCode: s.engineCodes?.[0],
    engineCodes: s.engineCodes || [],
    ktype: s.tdSubtypeNumber ? Number(s.tdSubtypeNumber) : undefined,
  };
}

// --- Σχέδια (SVG) με VIN — δεν αποθηκεύονται στη βάση, μόνο σύντομη μνήμη στη διεργασία ---
const memo = new Map(); // key → { at, p }
const MEMO_MS = 30 * 60_000;
function remember(key, fn) {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < MEMO_MS) return hit.p;
  const p = fn().catch((e) => { memo.delete(key); throw e; });
  memo.set(key, { at: Date.now(), p });
  if (memo.size > 300) memo.delete(memo.keys().next().value);
  return p;
}

async function rawText(path) {
  if (!carkit24Configured()) throw httpError(500, 'Λείπουν τα CARKIT24_API_KEY / CARKIT24_BASE_URL στο .env');
  const res = await fetch(base() + path, {
    headers: { 'X-API-KEY': process.env.CARKIT24_API_KEY, Accept: 'image/svg+xml, text/plain, */*' },
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw httpError(502, `Σφάλμα CarKit24 στο σχέδιο (HTTP ${res.status})`);
  return res.text();
}

// Καθαρισμός SVG πριν μπει στη σελίδα: χωρίς script, handlers, javascript: links, εξωτερικές αναφορές.
// Κάθε hotspot <a> παίρνει data-dvns="75630,75631" για το κλικ.
/**
 * VIN2: εκδόσεις (KType) που ταιριάζουν σε ένα VIN, χωρίς πλήρη ταυτοποίηση οχήματος.
 * Η CarKit24 δεν επιστρέφει εδώ το μοντέλο (mainType). Αποθήκευση 30 ημέρες, για να μην ξαναζητηθεί το ίδιο VIN.
 */
export async function subTypesByVin(vin) {
  checkId(vin, 'VIN');
  const r = await ckGet(`/external/search/vehicle-sub-types?vin=${vin}`, 30 * DAY);
  return (r?.subTypes || []).map(mapSubType);
}

export function cleanSvg(svg = '') {
  let s = String(svg)
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?(\[[\s\S]*?\])?\s*>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<script[^>]*\/>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject\s*>/gi, '')
    .replace(/<style[\s\S]*?<\/style\s*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(?:xlink:)?href\s*=\s*("[^"]*"|'[^']*')/gi, (m, v) => (/^["']\s*#/.test(v) ? m : ''));
  s = s.replace(/<a\b([^>]*?)\sdata="([^"]*)"([^>]*)>/gi, (m, pre, data, post) => {
    let dvns = [];
    try { dvns = JSON.parse(data.replace(/&quot;/g, '"')).map((x) => String(x.DVN || '')).filter((x) => /^\d{1,10}$/.test(x)); } catch {}
    return `<a${pre} data-dvns="${dvns.join(',')}"${post}>`;
  });
  return s.trim();
}

const num = (x) => (x === null || x === undefined || x === '' ? null : Number(x));

/** Ομάδες σχεδίων. Με VIN ή χωρίς (vin = null → «undefined», όπως ορίζει η CarKit24). */
export function graphicGroups(vin, mainTypeId) {
  if (vin) checkId(vin, 'VIN');
  checkId(mainTypeId, 'id μοντέλου');
  const v = vin || 'undefined';
  return remember(`g:${v}:${mainTypeId}`, async () => {
    const list = (await raw(`/external/search/graphical/article-groups/${v}/${mainTypeId}`)) || [];
    return list.map((g) => ({ id: g.identifier, name: g.name }));
  });
}

/**
 * Ένα σχέδιο: καθαρό SVG + (μόνο με VIN) κωδικοί OE ανά DVN.
 * Χωρίς VIN η CarKit24 δεν δίνει κωδικούς (oe-part-details: «Vin cannot be null»), άρα codes = false.
 */
export function graphic(vin, groupId) {
  if (vin) checkId(vin, 'VIN');
  checkId(groupId, 'id ομάδας');
  return remember(`s:${vin || '-'}:${groupId}`, async () => {
    const [svg, det] = await Promise.all([
      rawText(`/external/search/graphical/svg?groupIdentifier=${groupId}`),
      vin ? raw(`/external/search/graphical/oe-part-details/group?GroupIdentifier=${groupId}&Vin=${vin}`) : null,
    ]);
    const parts = [];
    for (const g of det?.dvnGroups || []) {
      for (const o of g.oePartDetails || []) {
        if (!o.oeNumber) continue;
        parts.push({
          dvn: String(g.dvnNumber ?? ''),
          number: o.oeNumber,
          name: o.oeName || o.name || o.articleName || '',
          genericName: o.genericArticleName || null,
          genericId: o.genericArticleIdentifier || null,
          price: num(o.price),
          priceDate: o.priceDate || null,
        });
      }
    }
    return {
      svg: cleanSvg(svg),
      codes: Boolean(vin),
      parts,
      dvnCount: (det?.dvnGroups || []).length,
      unresolved: (det?.unresolvedDvns || []).length,
    };
  });
}

export default {
  name: 'carkit24',

  async listMakes() {
    const list = (await ckGet('/external/search/vehicle-manufacturers')) || [];
    return list
      .filter((m) => m.name && m.active !== false)
      .map((m) => ({ id: m.identifier, name: m.name, main: Boolean(m.main) }))
      .sort((a, b) => Number(b.main) - Number(a.main) || a.name.localeCompare(b.name));
  },

  async listGroups(makeId) {
    const list = (await ckGet(`/external/search/vehicle-main-type-groups/${checkId(makeId, 'id μάρκας')}`)) || [];
    return list.map((g) => ({ id: g.identifier, name: g.name })).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  },

  async listModels(groupId) {
    const list = (await ckGet(`/external/search/vehicle-main-types/${checkId(groupId, 'id σειράς')}`)) || [];
    return list.map((t) => ({ id: t.identifier, fullName: t.name, ...splitPeriod(t.name) }));
  },

  async listTypes(modelId) {
    const r = await ckGet(`/external/search/vehicle-sub-types?mainTypeIdentifier=${checkId(modelId, 'id μοντέλου')}`);
    return (r?.subTypes || []).map(mapSubType).sort((a, b) => (a.engine || '').localeCompare(b.engine || '') || (a.kw || 0) - (b.kw || 0));
  },

  /**
   * Στοιχεία οχήματος από την επιλογή. Τα ονόματα βγαίνουν από τις λίστες της CarKit24
   * (όχι από ό,τι στέλνει ο browser), και ελέγχεται ότι τα ids ανήκουν το ένα στο άλλο.
   */
  async getVehicleType(typeId, { makeId, groupId, modelId } = {}) {
    const [makes, groups, models, types] = await Promise.all([
      this.listMakes(), this.listGroups(makeId), this.listModels(groupId), this.listTypes(modelId),
    ]);
    const make = makes.find((m) => m.id === makeId);
    const group = groups.find((g) => g.id === groupId);
    const model = models.find((m) => m.id === modelId);
    const type = types.find((t) => t.id === typeId);
    if (!make || !group || !model || !type) return null;
    return {
      make: make.name,
      model: model.name,
      variant: [type.name, type.detailName].filter(Boolean).join(' '),
      displayName: [make.name, model.name, type.name].join(' '),
      yearFrom: type.yearFrom || model.yearFrom,
      yearTo: type.yearTo || model.yearTo,
      engine: type.engine,
      ccm: type.ccm,
      kw: type.kw,
      hp: type.hp,
      engineCode: type.engineCode,
      engineCodes: type.engineCodes,
      ktypes: type.ktype ? [type.ktype] : [],
      // για μελλοντικές κλήσεις χωρίς VIN (πακέτα, άρθρα, δέντρο μοντέλου)
      selection: { makeId, groupId, mainTypeId: modelId, subTypeId: typeId },
    };
  },
};
