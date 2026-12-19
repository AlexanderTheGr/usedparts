import { ROOT } from './env.js';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import mongoose from 'mongoose';
import { signToken, requireAuth } from './lib/auth.js';
import catalog from './routes/catalog.js';
import vehicles from './routes/vehicles.js';
import parts from './routes/parts.js';
import templates from './routes/templates.js';
import exportRoutes from './routes/export.js';
import translations from './routes/translations.js';
import categoryRules from './routes/categoryRules.js';
import aftermarket from './routes/aftermarket.js';
import plates from './routes/plates.js';
import searchHistory from './routes/searchHistory.js';
import { ensureDefaults } from './seed.js';


const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));

const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d' }));

app.get('/api/health', (req, res) => res.json({ ok: true, db: mongoose.connection.readyState === 1 }));

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body || {};
  if (username === process.env.ADMIN_USER && password === process.env.ADMIN_PASS) {
    return res.json({ token: signToken(username), user: username });
  }
  res.status(401).json({ error: 'Λάθος στοιχεία' });
});

app.use('/api/export', exportRoutes); // προστατεύεται με ?key=
app.use('/api/catalog', requireAuth, catalog);
app.use('/api/vehicles', requireAuth, vehicles);
app.use('/api/parts', requireAuth, parts);
app.use('/api/templates', requireAuth, templates);
app.use('/api/translations', requireAuth, translations);
app.use('/api/category-rules', requireAuth, categoryRules);
app.use('/api/aftermarket', requireAuth, aftermarket);
app.use('/api/plates', requireAuth, plates);
app.use('/api/search-history', requireAuth, searchHistory);
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// React build
const DIST = path.join(ROOT, 'client', 'dist');
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST));
  app.get('*', (req, res) => res.sendFile(path.join(DIST, 'index.html')));
}

app.use((err, req, res, next) => {
  if (err.name === 'CastError') return res.status(400).json({ error: 'Μη έγκυρο id' });
  if (err.code === 11000) return res.status(409).json({ error: 'Διπλότυπη εγγραφή' });
  if (!err.status || err.status >= 500) console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Σφάλμα διακομιστή' });
});

const PORT = process.env.PORT || 3000;
// Χωρίς top-level await: το Passenger (Plesk) φορτώνει το startup file με require().
async function start() {
  await mongoose.connect(process.env.MONGODB_URI);
  await ensureDefaults();
  app.listen(PORT, () => console.log(`usedparts: http://localhost:${PORT}`));
}

start().catch((err) => {
  console.error('Αποτυχία εκκίνησης:', err);
  process.exit(1);
});
