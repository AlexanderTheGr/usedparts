import mongoose from 'mongoose';

// Ρύθμιση ανά κατηγορία ή ομάδα (κλειδί = το αρχικό όνομα από τον πάροχο, ίδιο σε όλα τα οχήματα).
// engine: αν ο τίτλος/η περιγραφή της καταχώρησης γράφει κινητήρα (κυβικά, καύσιμο, κωδικό, kW/PS).
// Η κατηγορία κληρονομεί από την ομάδα της· χωρίς ρύθμιση = με κινητήρα.
const CategoryRuleSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    engine: { type: Boolean, required: true },
  },
  { timestamps: true }
);

export default mongoose.model('CategoryRule', CategoryRuleSchema);
