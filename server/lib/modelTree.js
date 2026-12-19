// Δέντρο ανταλλακτικών ανά μοντέλο από το «αρχείο μοντέλων» της ProDevelop (βάση SHARED_DB, προεπιλογή «shared»).
// Καμία κλήση API: ομάδες του μοντέλου → γενικά είδη (allocations). Μόνο ανάγνωση.
import mongoose from 'mongoose';

const memo = new Map(); // mainTypeId → { at, p }
const MEMO_MS = 60 * 60_000;

const db = () => mongoose.connection.client.db(process.env.SHARED_DB || 'shared');

async function build(mainTypeId) {
  const groups = await db().collection('prodevelop_generic_article_groups')
    .find({ vehicleMainTypeIdentifier: mainTypeId }, { projection: { _id: 0, identifier: 1, name: 1 } }).toArray();
  if (!groups.length) return { nodes: [], articles: 0 };
  const alloc = await db().collection('prodevelop_generic_article_group_allocations')
    .find({ genericArticleGroupIdentifier: { $in: groups.map((g) => g.identifier) } },
      { projection: { _id: 0, genericArticleGroupIdentifier: 1, genericArticleIdentifier: 1, name: 1, notes: 1 } }).toArray();
  const gaIds = [...new Set(alloc.map((a) => a.genericArticleIdentifier))];
  const master = new Map((await db().collection('prodevelop_generic_articles')
    .find({ identifier: { $in: gaIds } }, { projection: { _id: 0, identifier: 1, name: 1 } }).toArray()).map((g) => [g.identifier, g.name]));

  // ομάδα → γενικό είδος (ένα παιδί ανά είδος, με όλες τις τοπικές ονομασίες/σημειώσεις)
  const byGroup = new Map();
  for (const a of alloc) {
    const m = byGroup.get(a.genericArticleGroupIdentifier) || new Map();
    const c = m.get(a.genericArticleIdentifier) || { names: new Set(), notes: new Set() };
    if (a.name) c.names.add(a.name);
    if (a.notes) c.notes.add(a.notes);
    m.set(a.genericArticleIdentifier, c);
    byGroup.set(a.genericArticleGroupIdentifier, m);
  }
  const nodes = groups.map((g) => {
    const m = byGroup.get(g.identifier) || new Map();
    const children = [...m].map(([gaId, c]) => {
      const generic = master.get(gaId) || null;
      const names = [...c.names];
      return {
        id: `ga:${g.identifier}:${gaId}`,
        gaId,
        name: names[0] || generic || gaId,
        generic,
        altNames: names.slice(1, 6),
        notes: [...c.notes].slice(0, 6),
      };
    }).sort((a, b) => a.name.localeCompare(b.name, 'de'));
    return { id: `grp:${g.identifier}`, groupId: g.identifier, name: g.name, count: children.length, children };
  }).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return { nodes, articles: gaIds.length };
}

export function modelTree(mainTypeId) {
  if (!/^[A-Za-z0-9]{1,40}$/.test(String(mainTypeId || ''))) throw Object.assign(new Error('Μη έγκυρο id μοντέλου'), { status: 400 });
  const hit = memo.get(mainTypeId);
  if (hit && Date.now() - hit.at < MEMO_MS) return hit.p;
  const p = build(mainTypeId).catch((e) => { memo.delete(mainTypeId); throw e; });
  memo.set(mainTypeId, { at: Date.now(), p });
  if (memo.size > 50) memo.delete(memo.keys().next().value);
  return p;
}
