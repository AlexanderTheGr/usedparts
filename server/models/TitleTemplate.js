import mongoose from 'mongoose';

// pattern με placeholders: {category} {make} {model} {variant} {year} {yearFrom} {yearTo}
// {engine} {engineCode} {fuel} {kw} {hp} {ccm} {oem} {vin} {sku}
const TitleTemplateSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    pattern: { type: String, required: true },
    descriptionPattern: String,
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export default mongoose.model('TitleTemplate', TitleTemplateSchema);
