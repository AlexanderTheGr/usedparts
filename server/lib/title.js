export function buildContext({ vehicle = {}, part = {} }) {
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
    .replace(/[ \t]+([,.)\]])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    // διαχωριστικά που έμειναν ορφανά επειδή ένα πεδίο ήταν κενό
    .replace(/([-–,])([ \t]*[-–,])+/g, '$1')
    .replace(/^[ \t]*[-–,][ \t]*|[ \t]*[-–,][ \t]*$/gm, '')
    .trim();
}
