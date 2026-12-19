import mongoose from 'mongoose';

// Δέντρο ανταλλακτικών ενός οχήματος όπως το έδωσε ο provider.
// kind: 'oe' (γνήσιο δέντρο κατασκευαστή) | 'tecdoc' (aftermarket, γενικά είδη TecDoc)
const VehicleCatalogSchema = new mongoose.Schema(
  {
    vehicle: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', required: true },
    kind: { type: String, enum: ['oe', 'tecdoc'], required: true },
    provider: String,
    status: { type: String, enum: ['loading', 'ready', 'error'], default: 'loading' },
    error: String,
    progress: { done: { type: Number, default: 0 }, total: { type: Number, default: 0 } },
    // κόμβοι: [{ id, name, count, parts?: [partId], children?: [...] }]
    nodes: { type: mongoose.Schema.Types.Mixed, default: undefined },
    // ανταλλακτικά: [{ id, number, name, add, price, qty, ga: [{id,name}], td: [{n,name}] }]
    parts: { type: mongoose.Schema.Types.Mixed, default: undefined },
    startedAt: Date,
    fetchedAt: Date,
  },
  { timestamps: true }
);
VehicleCatalogSchema.index({ vehicle: 1, kind: 1 }, { unique: true });

export default mongoose.model('VehicleCatalog', VehicleCatalogSchema);
