import TitleTemplate from './models/TitleTemplate.js';

export async function ensureDefaults() {
  if ((await TitleTemplate.countDocuments()) === 0) {
    await TitleTemplate.create([
      {
        name: 'Βασικό',
        pattern: '{category} {make} {model} {year} {engine}',
        descriptionPattern: 'Μεταχειρισμένο {category} για {make} {model} {engine} ({yearFrom}-{yearTo}). Κωδικός κινητήρα: {engineCode}. OEM: {oemAll}. Κωδ. αποθήκης: {sku}',
        isDefault: true,
      },
      { name: 'Με OEM', pattern: '{category} {make} {model} {engine} {oem}' },
    ]);
  }
}

