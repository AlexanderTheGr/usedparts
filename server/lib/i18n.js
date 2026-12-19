// Εφαρμογή των μεταφράσεων (συλλογή translations, kind: article) στα ονόματα κατηγοριών/ειδών.
// Χρησιμοποιείται η «Τελική μετάφραση» (el) μόνο όταν έχει εγκριθεί (reviewed)· αλλιώς μένει το γερμανικό.
import Translation from '../models/Translation.js';

const TTL = 60_000;
const GREEK = /[\u0370-\u03ff\u1f00-\u1fff]/;
let cache = { at: 0, p: null };

export function invalidateTranslations() {
  cache = { at: 0, p: null };
}

export function translationMap() {
  if (cache.p && Date.now() - cache.at < TTL) return cache.p;
  const p = Translation.find({ kind: 'article', reviewed: true, el: { $nin: ['', null] } }, { _id: 0, de: 1, el: 1 }).lean()
    .then((rows) => new Map(rows.map((r) => [r.de, r.el])))
    .catch((e) => { invalidateTranslations(); throw e; });
  cache = { at: Date.now(), p };
  return p;
}

// Μετάφραση ενός ονόματος. Επιστρέφει { name, nameOrig?, missing? }:
// nameOrig = το γερμανικό όταν βρέθηκε μετάφραση, missing = δεν υπάρχει μετάφραση (το όνομα μένει γερμανικό).
export function tr(map, name) {
  const s = String(name || '');
  if (!s || GREEK.test(s)) return { name: s };
  const el = map.get(s.trim());
  return el ? { name: el, nameOrig: s } : { name: s, missing: true };
}

// Δέντρο κόμβων { name, children? } → ίδιο δέντρο με ελληνικά ονόματα + στατιστικά φύλλων
export function trTree(map, nodes) {
  const stats = { total: 0, translated: 0, missing: [] };
  const walk = (list) => (list || []).map((n) => {
    const t = tr(map, n.name);
    const out = { ...n, ...t };
    if (n.children?.length) out.children = walk(n.children);
    else if (n.name) {
      stats.total += 1;
      if (t.missing) { if (stats.missing.length < 500) stats.missing.push(n.name); } else stats.translated += 1;
    }
    return out;
  });
  return { nodes: walk(nodes), stats };
}
