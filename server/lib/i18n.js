// Μεταφράσεις στην εφαρμογή (συλλογή translations).
//  - translationMap(kinds): de → el μόνο για εγκεκριμένες (reviewed) — αυτές εμφανίζονται στα ελληνικά
//  - registerNames(kind, names): νέα κείμενα που είδαμε σε κατάλογο/σχέδιο/εξοπλισμό μπαίνουν στη λίστα
//    «προς μετάφραση» (el κενό), ώστε η λίστα να μεγαλώνει όσο μπαίνουν VIN
// kind: article (ονόματα ειδών/κατηγορίες), group (σχέδια), equipment (εξοπλισμός), term (γλωσσάρι)
import Translation from '../models/Translation.js';

const TTL = 60_000;
export const GREEK = /[\u0370-\u03ff\u1f00-\u1fff]/;
const maps = new Map(); // 'article,group' → { at, p }
let known = { at: 0, p: null }; // Set από `${kind}\u0000${de}` για όλες τις εγγραφές (κάθε κατάσταση)

export function invalidateTranslations() {
  maps.clear();
  known = { at: 0, p: null };
}

export function translationMap(kinds = ['article', 'group']) {
  const key = kinds.join(',');
  const hit = maps.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.p;
  // αν το ίδιο κείμενο υπάρχει σε πολλά είδη, κερδίζει το πρώτο της λίστας
  const order = (k) => kinds.length - kinds.indexOf(k);
  const p = Translation.find({ kind: { $in: kinds }, reviewed: true, el: { $nin: ['', null] } }, { _id: 0, de: 1, el: 1, kind: 1 }).lean()
    .then((rows) => new Map(rows.sort((a, b) => order(a.kind) - order(b.kind)).map((r) => [r.de, r.el])))
    .catch((e) => { maps.delete(key); throw e; });
  maps.set(key, { at: Date.now(), p });
  return p;
}

function knownSet() {
  if (known.p && Date.now() - known.at < TTL) return known.p;
  const p = Translation.find({}, { _id: 0, de: 1, kind: 1 }).lean()
    .then((rows) => new Set(rows.map((r) => `${r.kind}\u0000${r.de}`)))
    .catch((e) => { known = { at: 0, p: null }; throw e; });
  known = { at: Date.now(), p };
  return p;
}

// Καταγραφή νέων κειμένων προς μετάφραση. Δεν περιμένει (fire-and-forget) και δεν ρίχνει σφάλμα.
export function registerNames(kind, names) {
  (async () => {
    const set = await knownSet();
    const fresh = [...new Set((names || []).map((n) => String(n || '').trim()))]
      .filter((n) => n && n.length <= 300 && !GREEK.test(n) && !/^[\d\s.,/-]+$/.test(n) && !set.has(`${kind}\u0000${n}`));
    if (!fresh.length) return;
    fresh.forEach((n) => set.add(`${kind}\u0000${n}`));
    await Translation.bulkWrite(fresh.map((de) => ({
      updateOne: {
        filter: { de, kind },
        update: { $setOnInsert: { el: '', aiEl: '', alt: [], note: '', example: '', count: 1, source: 'ai', reviewed: false } },
        upsert: true,
      },
    })), { ordered: false });
  })().catch((e) => console.error('registerNames:', e.message));
}

// Μετάφραση ενός ονόματος. Επιστρέφει { name, nameOrig?, missing? }:
// nameOrig = το γερμανικό όταν βρέθηκε μετάφραση, missing = δεν υπάρχει εγκεκριμένη μετάφραση.
export function tr(map, name) {
  const s = String(name || '');
  if (!s || GREEK.test(s)) return { name: s };
  const el = map.get(s.trim());
  return el ? { name: el, nameOrig: s } : { name: s, missing: true };
}

// Δέντρο κόμβων { name, children? } → ίδιο δέντρο με ελληνικά ονόματα + στατιστικά φύλλων
export function trTree(map, nodes) {
  const stats = { total: 0, translated: 0, missing: [] };
  const names = [];
  const walk = (list) => (list || []).map((n) => {
    const t = tr(map, n.name);
    const out = { ...n, ...t };
    if (n.name) names.push(n.name);
    if (n.children?.length) out.children = walk(n.children);
    else if (n.name) {
      stats.total += 1;
      if (t.missing) { if (stats.missing.length < 500) stats.missing.push(n.name); } else stats.translated += 1;
    }
    return out;
  });
  return { nodes: walk(nodes), stats, names };
}
