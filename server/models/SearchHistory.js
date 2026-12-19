import mongoose from 'mongoose';

// Ιστορικό αναζητήσεων στη σελίδα «Νέο όχημα» (τελευταίες 50 ανά είδος).
// kind: plate | vin | vin2 | vin3 | manual. query: ό,τι χρειάζεται για να ξανατρέξει η αναζήτηση.
const schema = new mongoose.Schema({
  kind: { type: String, required: true, enum: ['plate', 'vin', 'vin2', 'vin3', 'manual'] },
  query: { type: String, required: true },
  label: { type: String, default: '' },
  user: { type: String, default: '' },
}, { timestamps: true });
schema.index({ kind: 1, query: 1 }, { unique: true });
schema.index({ kind: 1, updatedAt: -1 });

export default mongoose.model('SearchHistory', schema);
