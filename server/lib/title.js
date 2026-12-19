// engine: false → τα στοιχεία κινητήρα μένουν κενά (π.χ. καπό: «Volkswagen Golf (2008-2012)» χωρίς κυβικά/καύσιμο)
const ENGINE_FIELDS = ['engine', 'engineCode', 'fuel', 'kw', 'hp', 'ccm'];

export function buildContext({ vehicle = {}, part = {}, engine = true }) {
  const ctx = baseContext(vehicle, part);
  if (!engine) for (const k of ENGINE_FIELDS) ctx[k] = '';
  return ctx;
}

function baseContext(vehicle, part) {
  const path = part.categoryPath || [];
  return {
    category: part.categoryName || '',
    categoryPath: [...path, part.categoryName].filter(Boolean).join(' > '),
    group: path[0] || '',
    make: vehicle.make || '',
    model: vehicle.model || '',
    variant: vehicle.variant || '',
    year: vehicle.year || vehicle.yearFrom || '',
    yearFrom: vehicle.yearFrom || '',
    yearTo: vehicle.yearTo || '',
    years: vehicle.yearFrom ? `${vehicle.yearFrom}-${vehicle.yearTo || ''}` : (vehicle.year || ''),
    engine: vehicle.engine || '',
    engineCode: vehicle.engineCode || '',
    fuel: vehicle.fuel || '',
    kw: vehicle.kw || '',
    hp: vehicle.hp || '',
    ccm: vehicle.ccm || '',
    vin: vehicle.vin || '',
    oem: (part.oemCodes || [])[0] || '',
    oemAll: (part.oemCodes || []).join(', '),
    sku: part.sku || '',
  };
}

export function renderPattern(pattern, ctx) {
  return (pattern || '')
    .replace(/\{(\w+)\}/g, (_, k) => (ctx[k] ?? '').toString())
    .replace(/\(\s*\)|\[\s*\]/g, '')
    // πρόταση «Ετικέτα: .» που έμεινε χωρίς τιμή (π.χ. «Κωδικός κινητήρα: .»)
    .replace(/\s*[^.\n:]+:[ \t]*\./g, '')
    .replace(/[ \t]+([,.)\]])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    // διαχωριστικά που έμειναν ορφανά επειδή ένα πεδίο ήταν κενό
    .replace(/([-–,])([ \t]*[-–,])+/g, '$1')
    .replace(/^[ \t]*[-–,][ \t]*|[ \t]*[-–,][ \t]*$/gm, '')
    .trim();
}
