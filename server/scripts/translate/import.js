// Φορτώνει το γλωσσάρι (out/glossary.json) στη συλλογή translations (kind: term).
// Δεν πειράζει εγγραφές που έχουν ήδη ελεγχθεί ή διορθωθεί από τον χρήστη.
// Χρήση: node server/scripts/translate/import.js
import '../../env.js';
import fs from 'node:fs';
import mongoose from 'mongoose';
import Translation from '../../models/Translation.js';

const gl = JSON.parse(fs.readFileSync('server/scripts/translate/out/glossary.json', 'utf8'));
await mongoose.connect(process.env.MONGODB_URI);
await Translation.syncIndexes();
const split = (s) => String(s || '').split('/').map((x) => x.trim()).filter(Boolean);
const res = await Translation.bulkWrite(gl.map((g) => ({
  updateOne: {
    filter: { de: g.de, kind: 'term' },
    update: {
      $set: { aiEl: g.el, alt: split(g.alt), note: g.note || '', example: g.example || '', count: g.weight || 0 },
      $setOnInsert: { el: g.el, source: 'ai', reviewed: false, model: process.env.TRANSLATE_MODEL || 'claude-opus-5-5' },
    },
    upsert: true,
  },
})));
console.log(`Γλωσσάρι: ${res.upsertedCount} νέοι όροι, ${res.modifiedCount} ενημερώθηκαν (σύνολο ${gl.length}).`);
await mongoose.disconnect();
