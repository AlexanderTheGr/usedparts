import mongoose from 'mongoose';

// Τιμοκατάλογος aftermarket (import από Excel): γνήσιος κωδικός → κωδικός aftermarket → τιμή λιανικής χωρίς ΦΠΑ.
// oem = κανονικοποιημένος γνήσιος κωδικός (κεφαλαία, χωρίς κενά/τελείες/παύλες) για αναζήτηση.
const AftermarketPriceSchema = new mongoose.Schema(
  {
    oem: { type: String, required: true, index: true },
    oemRaw: String,
    amCode: { type: String, default: '' },
    price: { type: Number, required: true }, // λιανική χωρίς ΦΠΑ
    file: String,
  },
  { timestamps: true }
);
AftermarketPriceSchema.index({ oem: 1, amCode: 1 }, { unique: true });
AftermarketPriceSchema.index({ amCode: 1 });

export default mongoose.model('AftermarketPrice', AftermarketPriceSchema);
