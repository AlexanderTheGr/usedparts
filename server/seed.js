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

// npm run seed
if (process.argv[1]?.replace(/\\/g, '/').endsWith('server/seed.js')) {
  await import('./env.js');
  const { default: mongoose } = await import('mongoose');
  await mongoose.connect(process.env.MONGODB_URI);
  await ensureDefaults();
  console.log('ok');
  await mongoose.disconnect();
}
