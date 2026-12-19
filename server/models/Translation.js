import mongoose from 'mongoose';

// Μία εγγραφή ανά γερμανικό κείμενο και είδος (term = όρος γλωσσαρίου, article = όνομα είδους, group = ομάδα/σχέδιο…).
// aiEl: η αρχική πρόταση του AI (μένει για σύγκριση/επαναφορά) — el: η τελική μετάφραση που χρησιμοποιεί η εφαρμογή.
const TranslationSchema = new mongoose.Schema(
  {
    de: { type: String, required: true },
    kind: { type: String, required: true, default: 'term' },
    el: { type: String, default: '' },
    aiEl: { type: String, default: '' },
    alt: { type: [String], default: [] },
    note: { type: String, default: '' },
    example: { type: String, default: '' },
    count: { type: Number, default: 0 },
    source: { type: String, enum: ['ai', 'manual'], default: 'ai' },
    reviewed: { type: Boolean, default: false },
    model: String,
  },
  { timestamps: true, collection: 'translations' }
);
TranslationSchema.index({ de: 1, kind: 1 }, { unique: true });
TranslationSchema.index({ kind: 1, reviewed: 1, count: -1 });

export default mongoose.model('Translation', TranslationSchema);
