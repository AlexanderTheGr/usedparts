// npm run seed — δημιουργεί τα προεπιλεγμένα πρότυπα αν λείπουν
import './env.js';
import mongoose from 'mongoose';
import { ensureDefaults } from './seed.js';

mongoose
  .connect(process.env.MONGODB_URI)
  .then(ensureDefaults)
  .then(() => console.log('ok'))
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
