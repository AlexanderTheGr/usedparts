import mongoose from 'mongoose';

const PhotoSchema = new mongoose.Schema({
  file: String, // όνομα αρχείου στο UPLOAD_DIR
  originalName: String,
  order: { type: Number, default: 0 },
});

const PartSchema = new mongoose.Schema(
  {
    sku: { type: String, unique: true },
    vehicle: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', index: true, required: true },
    vin: { type: String, index: true },
    categoryId: { type: String, index: true },
    categoryName: String,
    categoryPath: [String],
    oemCodes: { type: [String], index: true },
    title: String,
    description: String,
    condition: { type: String, enum: ['used', 'used_good', 'used_damaged', 'refurbished', 'new'], default: 'used' },
    price: Number,
    cost: Number, // κόστος (εσωτερικό, δεν βγαίνει στα feeds)
    // τιμή γνησίου ανά κωδικό από τον κατάλογο του API (κατά τη δημιουργία) — μόνο ως αναφορά
    oePrices: { type: [{ _id: false, code: String, price: Number }], default: undefined },
    currency: { type: String, default: 'EUR' },
    quantity: { type: Number, default: 1 },
    location: String, // ράφι / θέση αποθήκης
    status: { type: String, enum: ['draft', 'active', 'reserved', 'sold', 'archived'], default: 'draft', index: true },
    photos: [PhotoSchema],
    // πού δημοσιεύεται
    channels: {
      cargr: { type: Boolean, default: false },
      web: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

PartSchema.index({ title: 'text', oemCodes: 'text', sku: 'text' });

export default mongoose.model('Part', PartSchema);
