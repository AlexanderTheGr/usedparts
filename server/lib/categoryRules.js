import CategoryRule from '../models/CategoryRule.js';

export async function rulesMap() {
  return new Map((await CategoryRule.find({}, { _id: 0, key: 1, engine: 1 }).lean()).map((r) => [r.key, r.engine]));
}

// Αλυσίδα ονομάτων από τη ρίζα ως την κατηγορία (αρχικά ονόματα) στο δέντρο του οχήματος
export function chainOf(tree, id) {
  const walk = (nodes, path) => {
    for (const n of nodes || []) {
      const p = [...path, n.name];
      if (String(n.id) === String(id)) return p;
      const hit = n.children?.length && walk(n.children, p);
      if (hit) return hit;
    }
    return null;
  };
  return walk(tree, []);
}

// Η πιο ειδική ρύθμιση κερδίζει (κατηγορία → ομάδα → ρίζα)· προεπιλογή: με κινητήρα
export function engineFor(rules, chain) {
  for (let i = (chain || []).length - 1; i >= 0; i -= 1) {
    if (rules.has(chain[i])) return rules.get(chain[i]);
  }
  return true;
}

// Για μια καταχώρηση: ψάχνει την κατηγορία στο δέντρο του οχήματος, αλλιώς χρησιμοποιεί path + όνομα της καταχώρησης
export function engineForPart(rules, vehicle, part) {
  const chain = chainOf(vehicle?.categories, part.categoryId) || [...(part.categoryPath || []), part.categoryName];
  return engineFor(rules, chain);
}
