import mongoose from 'mongoose';

const CategoryNodeSchema = new mongoose.Schema({}, { strict: false, _id: false });

const VehicleSchema = new mongoose.Schema(
  {
    vin: { type: String, uppercase: true, trim: true, index: { unique: true, sparse: true } },
    source: { type: String, enum: ['vin', 'manual'], required: true },
    // ταυτοποίηση οχήματος (από τον provider)
    make: String,
    model: String,
    variant: String,
    yearFrom: Number,
    yearTo: Number,
    year: Number,
    engine: String,
    engineCode: String,
    fuel: String,
    kw: Number,
    hp: Number,
    ccm: Number,
    bodyType: String,
    // στοιχεία του συγκεκριμένου φυσικού οχήματος
    color: String,
    mileage: Number,
    registration: String,
    stockNo: String,
    notes: String,
    status: { type: String, enum: ['in_stock', 'dismantling', 'dismantled', 'scrapped'], default: 'in_stock' },
    provider: {
      name: String, // π.χ. mock, tecdoc
      vehicleId: String, // id τύπου οχήματος στον provider
      raw: mongoose.Schema.Types.Mixed,
    },
    // cache του δέντρου κατηγοριών για να μη χτυπάμε συνέχεια το API
    categories: { type: [CategoryNodeSchema], default: undefined },
    categoriesFetchedAt: Date,
  },
  { timestamps: true }
);

VehicleSchema.virtual('label').get(function () {
  return [this.make, this.model, this.variant, this.year || this.yearFrom, this.engine].filter(Boolean).join(' ');
});
VehicleSchema.set('toJSON', { virtuals: true });

export default mongoose.model('Vehicle', VehicleSchema);
