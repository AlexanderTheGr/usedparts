// Μεταφράσεις DE → EL με το Claude API (Anthropic).
//   glossary : μεταφράζει τους συχνούς όρους (out/terms.json) → out/glossary.json + out/glossary-review.csv
//   pilot    : μεταφράζει τα N πιο συχνά ονόματα ειδών με το γλωσσάρι → out/pilot.json + out/pilot-review.csv
//              και τα γράφει στη συλλογή «translations» της βάσης usedparts (source: ai, reviewed: false)
//   catalog  : μεταφράζει τα ονόματα που εμφανίζονται στις κατηγορίες των οχημάτων της βάσης
//              (δέντρο OE, TecDoc, κατηγορίες οχήματος) και δεν έχουν ακόμα μετάφραση — ίδια έξοδος με pilot
//   graphics : μεταφράζει τα ονόματα των σχεδίων CarKit24 των οχημάτων της βάσης (kind: group)
//   --dry    : (με catalog/graphics) μόνο μετράει τι λείπει, χωρίς κλήση API
// Χρήση: node server/scripts/translate/translate.js glossary [όροι=500]
//        node server/scripts/translate/translate.js pilot [ονόματα=200]
//        node server/scripts/translate/translate.js catalog [μέγιστο=2000] [--dry]
//        node server/scripts/translate/translate.js graphics [μέγιστο=2000] [--dry]
// Το κλειδί διαβάζεται από το .env (ANTHROPIC_API_KEY) και δεν τυπώνεται πουθενά.
import '../../env.js';
import fs from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import mongoose from 'mongoose';

const MODEL = process.env.TRANSLATE_MODEL || 'claude-opus-5-5';
const EFFORT = process.env.TRANSLATE_EFFORT || 'medium';
const PRICE = { in: 4, out: 20, cacheRead: 0.2, cacheWrite: 5 }; // $ ανά 1M tokens (Opus 5.5)
const OUT = 'server/scripts/translate/out';
const BATCH = 100;

const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const [mode, nArg] = args.filter((a) => a !== '--dry');
// graphics → ονόματα σχεδίων (Ομάδες / σχέδια), τα υπόλοιπα → ονόματα ειδών
const KIND = mode === 'graphics' ? 'group' : 'article';
if (!['glossary', 'pilot', 'catalog', 'graphics'].includes(mode)) {
  console.error('Χρήση: translate.js glossary|pilot|catalog|graphics [πλήθος] [--dry]');
  process.exit(1);
}
if (!process.env.ANTHROPIC_API_KEY && !DRY) {
  console.error('Λείπει το ANTHROPIC_API_KEY από το .env.');
  process.exit(1);
}

const client = DRY ? null : new Anthropic();
const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, calls: 0 };

const CONTEXT = `Είσαι επαγγελματίας μεταφραστής τεχνικής ορολογίας αυτοκινήτου από τα γερμανικά στα ελληνικά.
Τα κείμενα προέρχονται από γερμανικό κατάλογο γνήσιων ανταλλακτικών (ProDevelop / CarKit24):
ονόματα ειδών ανταλλακτικών, ομάδων καταλόγου και σχεδιαγραμμάτων.
Η μετάφραση θα εμφανίζεται σε ελληνική εφαρμογή διαχείρισης μεταχειρισμένων ανταλλακτικών
(μάντρα / ανακύκλωση οχημάτων) και στους τίτλους αγγελιών πώλησης.

Κανόνες:
- Χρησιμοποίησε την ορολογία που χρησιμοποιεί η ελληνική αγορά ανταλλακτικών και τα συνεργεία,
  όχι κατά λέξη μετάφραση. Π.χ. «Stoßfänger» → «προφυλακτήρας», «Anlasser» → «μίζα».
- Σύντομο ύφος τίτλου καταλόγου, χωρίς άρθρα, με κεφαλαίο μόνο το πρώτο γράμμα.
- Πλευρές και θέσεις: links → αριστερό/ή, rechts → δεξί/ά, vorne → εμπρός, hinten → πίσω,
  oben → πάνω, unten → κάτω, innen → εσωτερικό/ή, außen → εξωτερικό/ή (με σωστό γένος).
- Κράτα αμετάφραστους κωδικούς, αριθμούς, μονάδες και συντομογραφίες (π.χ. ABS, ESP, LED, 12V, M8).
- Αν το κείμενο είναι ήδη αριθμός ή κωδικός, επέστρεψέ το ως έχει.`;

function cost() {
  return (usage.input * PRICE.in + usage.output * PRICE.out
    + usage.cacheRead * PRICE.cacheRead + usage.cacheWrite * PRICE.cacheWrite) / 1e6;
}

async function ask(system, payload, schema) {
  const res = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: EFFORT, format: { type: 'json_schema', schema } },
    system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: JSON.stringify(payload) }],
  });
  usage.calls += 1;
  usage.input += res.usage.input_tokens || 0;
  usage.output += res.usage.output_tokens || 0;
  usage.cacheRead += res.usage.cache_read_input_tokens || 0;
  usage.cacheWrite += res.usage.cache_creation_input_tokens || 0;
  if (res.stop_reason === 'refusal') throw new Error(`Άρνηση μοντέλου: ${res.stop_details?.category || '—'}`);
  if (res.stop_reason === 'max_tokens') throw new Error('Η απάντηση κόπηκε (max_tokens) — μικρότερη παρτίδα.');
  const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  return JSON.parse(text);
}

const csv = (rows, cols) => '﻿' + [cols.join(';'),
  ...rows.map((r) => cols.map((c) => `"${String(r[c] ?? '').replace(/"/g, '""')}"`).join(';'))].join('\r\n');

async function glossary() {
  const limit = Number(nArg) || 500;
  const terms = JSON.parse(fs.readFileSync(`${OUT}/terms.json`, 'utf8')).slice(0, limit);
  const schema = {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            i: { type: 'integer' },
            el: { type: 'string' },
            alt: { type: 'array', items: { type: 'string' } },
            note: { type: 'string' },
          },
          required: ['i', 'el', 'alt', 'note'],
          additionalProperties: false,
        },
      },
    },
    required: ['items'],
    additionalProperties: false,
  };
  const system = `${CONTEXT}

Εργασία: φτιάχνουμε γλωσσάρι. Θα λάβεις JSON με λίστα όρων { i, de, examples }.
Οι όροι είναι μεμονωμένες λέξεις (συχνά τμήματα σύνθετων λέξεων)· τα examples δείχνουν πώς χρησιμοποιούνται.
Για κάθε όρο δώσε:
- el: την προτεινόμενη ελληνική απόδοση (ουδέτερο ή ονομαστική ενικού, όπως θα μπει σε τίτλο),
- alt: 0–2 εναλλακτικές που χρησιμοποιούνται επίσης στην αγορά (κενή λίστα αν δεν υπάρχουν),
- note: σύντομη σημείωση μόνο όταν η απόδοση εξαρτάται από τα συμφραζόμενα, αλλιώς κενό.
Επέστρεψε ένα στοιχείο για κάθε i.`;
  const result = [];
  for (let s = 0; s < terms.length; s += BATCH) {
    const chunk = terms.slice(s, s + BATCH).map((t, k) => ({ i: s + k, de: t.term, examples: t.examples }));
    const { items } = await ask(system, { terms: chunk }, schema);
    const byI = new Map(items.map((x) => [x.i, x]));
    for (const c of chunk) {
      const x = byI.get(c.i) || { el: '', alt: [], note: 'ΛΕΙΠΕΙ' };
      const t = terms[c.i];
      result.push({ de: t.term, el: x.el, alt: x.alt.join(' / '), note: x.note, weight: t.weight, example: t.examples[0] || '' });
    }
    console.log(`  ${Math.min(s + BATCH, terms.length)}/${terms.length} όροι — κόστος μέχρι τώρα $${cost().toFixed(3)}`);
  }
  fs.writeFileSync(`${OUT}/glossary.json`, JSON.stringify(result, null, 2));
  fs.writeFileSync(`${OUT}/glossary-review.csv`, csv(result, ['de', 'el', 'alt', 'note', 'example', 'weight']));
  console.log(`Γλωσσάρι: ${result.length} όροι → ${OUT}/glossary.json, ${OUT}/glossary-review.csv`);
}

// Ονόματα κατηγοριών/ειδών που εμφανίζονται στα οχήματα της βάσης και δεν έχουν μετάφραση (kind: article).
// weight = σε πόσα σημεία εμφανίζονται.
const GREEK = /[\u0370-\u03ff\u1f00-\u1fff]/;
async function catalogNames(limit) {
  const db = mongoose.connection.db;
  const seen = new Map();
  const add = (n) => { const s = String(n || '').trim(); if (s && !GREEK.test(s)) seen.set(s, (seen.get(s) || 0) + 1); };
  for (const c of await db.collection('vehiclecatalogs').find({ status: 'ready' }, { projection: { nodes: 1, parts: 1 } }).toArray()) {
    for (const n of c.nodes || []) { add(n.name); for (const ch of n.children || []) add(ch.name); }
    for (const p of c.parts || []) { add(p.name); for (const g of p.ga || []) add(g.name); for (const t of p.td || []) add(t.name); }
  }
  for (const v of await db.collection('vehicles').find({ categories: { $exists: true } }, { projection: { categories: 1 } }).toArray()) {
    for (const n of v.categories || []) { add(n.name); for (const ch of n.children || []) add(ch.name); }
  }
  return missingOf(seen, limit);
}

async function missingOf(seen, limit) {
  const db = mongoose.connection.db;
  const done = new Set((await db.collection('translations').find({ kind: KIND, de: { $in: [...seen.keys()] }, el: { $ne: '' } }, { projection: { _id: 0, de: 1 } }).toArray()).map((t) => t.de));
  const missing = [...seen].filter(([de]) => !done.has(de)).sort((a, b) => b[1] - a[1]).map(([de, weight]) => ({ de, weight }));
  console.log(`Ονόματα (${KIND === 'group' ? 'σχέδια' : 'κατηγορίες'}) οχημάτων: ${seen.size} · με μετάφραση: ${done.size} · λείπουν: ${missing.length}`);
  return missing.slice(0, limit);
}

// Ονόματα σχεδίων CarKit24 για κάθε όχημα με γνωστό μοντέλο (λίστα ομάδων· τα ίδια τα σχέδια δεν ανοίγονται).
async function graphicsNames(limit) {
  const { graphicGroups, carkit24Configured } = await import('../../providers/carkit24.js');
  if (!carkit24Configured()) throw new Error('Η CarKit24 δεν είναι ρυθμισμένη (.env)');
  const seen = new Map();
  const vehicles = await mongoose.connection.db.collection('vehicles').find({}, { projection: { vin: 1, source: 1, make: 1, model: 1, 'provider.raw.mainType.identifier': 1, 'provider.raw.selection.mainTypeId': 1 } }).toArray();
  for (const v of vehicles) {
    const mainTypeId = v.provider?.raw?.mainType?.identifier || v.provider?.raw?.selection?.mainTypeId;
    if (!mainTypeId) continue;
    try {
      const groups = await graphicGroups(v.source === 'vin' ? v.vin : null, mainTypeId);
      console.log(`  ${v.make} ${v.model}: ${groups.length} σχέδια`);
      for (const g of groups) { const n = String(g.name || '').trim(); if (n && !GREEK.test(n)) seen.set(n, (seen.get(n) || 0) + 1); }
    } catch (e) { console.log(`  ${v.make} ${v.model}: σφάλμα ${e.message}`); }
  }
  return missingOf(seen, limit);
}

async function pilot() {
  const limit = Number(nArg) || (mode === 'pilot' ? 200 : 2000);
  // γλωσσάρι από τη βάση: περιλαμβάνει τις διορθώσεις του χρήστη από τη σελίδα «Μεταφράσεις»
  await mongoose.connect(process.env.MONGODB_URI);
  const gl = await mongoose.connection.db.collection('translations')
    .find({ kind: 'term', el: { $ne: '' } }, { projection: { _id: 0, de: 1, el: 1 } }).sort({ count: -1 }).toArray();
  if (!gl.length) throw new Error('Δεν υπάρχει γλωσσάρι στη βάση — τρέξτε πρώτα glossary και import.');
  const names = mode === 'catalog' ? await catalogNames(limit)
    : mode === 'graphics' ? await graphicsNames(limit)
    : JSON.parse(fs.readFileSync(`${OUT}/top-names.json`, 'utf8')).slice(0, limit);
  if (DRY || !names.length) {
    if (DRY) console.log('Παράδειγμα:', names.slice(0, 15).map((n) => n.de).join(' | '));
    await mongoose.disconnect();
    return;
  }
  fs.mkdirSync(OUT, { recursive: true });
  const glossaryText = gl.map((g) => `${g.de} = ${g.el}`).join('\n');
  const system = `${CONTEXT}

Γλωσσάρι που ΠΡΕΠΕΙ να ακολουθείς για συνέπεια (γερμανικός όρος = ελληνική απόδοση):
${glossaryText}

Εργασία: θα λάβεις JSON με λίστα { i, de }. Μετάφρασε κάθε de σε φυσικό ελληνικό τίτλο ανταλλακτικού.
Οι γερμανικές σύνθετες λέξεις αναλύονται στα μέρη τους (π.χ. «Hinterachsträger» → «Γέφυρα πίσω άξονα»).
Επέστρεψε ένα στοιχείο για κάθε i.`;
  const schema = {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: { i: { type: 'integer' }, el: { type: 'string' } },
          required: ['i', 'el'],
          additionalProperties: false,
        },
      },
    },
    required: ['items'],
    additionalProperties: false,
  };
  const result = [];
  for (let s = 0; s < names.length; s += BATCH) {
    const chunk = names.slice(s, s + BATCH).map((n, k) => ({ i: s + k, de: n.de }));
    const { items } = await ask(system, { names: chunk }, schema);
    const byI = new Map(items.map((x) => [x.i, x.el]));
    for (const c of chunk) result.push({ de: c.de, el: byI.get(c.i) || '', weight: names[c.i].weight });
    console.log(`  ${Math.min(s + BATCH, names.length)}/${names.length} ονόματα — κόστος μέχρι τώρα $${cost().toFixed(3)}`);
  }
  fs.writeFileSync(`${OUT}/pilot.json`, JSON.stringify(result, null, 2));
  fs.writeFileSync(`${OUT}/pilot-review.csv`, csv(result, ['de', 'el', 'weight']));

  const col = mongoose.connection.db.collection('translations');
  const now = new Date();
  await col.bulkWrite(result.filter((r) => r.el).map((r) => ({
    updateOne: {
      filter: { de: r.de, kind: KIND },
      // aiEl ενημερώνεται πάντα· το el μόνο σε νέα εγγραφή, ώστε να μη χάνονται διορθώσεις
      update: {
        $set: { aiEl: r.el, count: r.weight, updatedAt: now },
        $setOnInsert: { el: r.el, alt: [], note: '', example: '', source: 'ai', reviewed: false, model: MODEL, createdAt: now },
      },
      upsert: true,
    },
  })));
  await mongoose.disconnect();

  // εκτίμηση για όλα τα μοναδικά ονόματα ειδών + ομάδων
  const per = cost() / names.length;
  console.log(`Πιλότος: ${result.length} ονόματα → ${OUT}/pilot-review.csv και συλλογή translations`);
  console.log(`Εκτίμηση: ~$${(per * 25510).toFixed(0)} για τα 25.510 ονόματα ειδών, ~$${(per * 26289).toFixed(0)} για τις 26.289 ομάδες (χωρίς έκπτωση Batch API 50%).`);
}

try {
  if (mode === 'glossary') await glossary();
  else await pilot();
} catch (e) {
  if (e instanceof Anthropic.AuthenticationError) console.error('Το ANTHROPIC_API_KEY δεν έγινε δεκτό.');
  else if (e instanceof Anthropic.RateLimitError) console.error('Όριο αιτημάτων (429) — δοκιμάστε ξανά σε λίγο.');
  else if (e instanceof Anthropic.APIError) console.error(`Σφάλμα API ${e.status}: ${e.message}`);
  else console.error(e.message);
  process.exitCode = 1;
} finally {
  console.log(`Κλήσεις: ${usage.calls}, tokens in ${usage.input} / out ${usage.output} / cache ${usage.cacheRead}, κόστος ≈ $${cost().toFixed(3)} (${MODEL}, effort ${EFFORT})`);
}
