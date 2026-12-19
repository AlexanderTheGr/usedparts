// Βήμα 1 μεταφράσεων: βγάζει τους πιο συχνούς γερμανικούς όρους από το αρχείο μοντέλων (μόνο ανάγνωση).
// Συχνότητα = σε πόσες γραμμές allocations εμφανίζεται κάθε γενικό είδος (όσο πιο κοινό, τόσο πιο σημαντικό).
// Χρήση: node server/scripts/translate/extract-terms.js [πλήθος όρων=500]
import '../../env.js';
import fs from 'node:fs';
import mongoose from 'mongoose';

const LIMIT = Number(process.argv[2]) || 500;
const OUT = 'server/scripts/translate/out';
fs.mkdirSync(OUT, { recursive: true });

await mongoose.connect(process.env.MONGODB_URI);
const db = mongoose.connection.client.db(process.env.SHARED_DB || 'shared');

console.log('Μέτρηση χρήσης γενικών ειδών (allocations)…');
const usage = new Map((await db.collection('prodevelop_generic_article_group_allocations').aggregate([
  { $group: { _id: '$genericArticleIdentifier', n: { $sum: 1 } } },
], { allowDiskUse: true }).toArray()).map((r) => [r._id, r.n]));

const articles = await db.collection('prodevelop_generic_articles')
  .find({}, { projection: { _id: 0, identifier: 1, name: 1 } }).toArray();

// μοναδικά ονόματα με βάρος
const names = new Map();
for (const a of articles) {
  if (!a.name) continue;
  names.set(a.name, (names.get(a.name) || 0) + (usage.get(a.identifier) || 0));
}
const groupNames = await db.collection('prodevelop_generic_article_groups').aggregate([
  { $group: { _id: '$name', n: { $sum: 1 } } },
], { allowDiskUse: true }).toArray();

// λέξεις (χωρίς αριθμούς/σύμβολα), μαζί με τα πιο συχνά παραδείγματα
const words = new Map();
const add = (text, w, src) => {
  for (const t of String(text).split(/[\s,;:()/+\-–"„“.]+/)) {
    if (t.length < 3 || /\d/.test(t)) continue;
    const e = words.get(t) || { term: t, weight: 0, names: 0, groups: 0, examples: [] };
    e.weight += w;
    e[src] += 1;
    if (e.examples.length < 3 && !e.examples.includes(text)) e.examples.push(text);
    words.set(t, e);
  }
};
for (const [name, w] of [...names].sort((a, b) => b[1] - a[1])) add(name, w, 'names');
for (const g of groupNames.sort((a, b) => b.n - a.n)) add(g._id, g.n, 'groups');

const terms = [...words.values()].sort((a, b) => b.weight - a.weight).slice(0, LIMIT);
const topNames = [...names].sort((a, b) => b[1] - a[1]).map(([de, weight]) => ({ de, weight }));

fs.writeFileSync(`${OUT}/terms.json`, JSON.stringify(terms, null, 2));
fs.writeFileSync(`${OUT}/top-names.json`, JSON.stringify(topNames, null, 2));
console.log(`Μοναδικά ονόματα ειδών: ${names.size}, ομάδων: ${groupNames.length}, λέξεις: ${words.size}`);
console.log(`Γράφτηκαν ${terms.length} όροι → ${OUT}/terms.json και ${topNames.length} ονόματα → ${OUT}/top-names.json`);
console.log('Top 40:', terms.slice(0, 40).map((t) => t.term).join(', '));
await mongoose.disconnect();
