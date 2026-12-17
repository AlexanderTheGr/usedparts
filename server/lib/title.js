export function buildContext({ vehicle = {}, part = {} }) {
  return {
    category: part.categoryName || '',
    make: vehicle.make || '',
    model: vehicle.model || '',
    variant: vehicle.variant || '',
    year: vehicle.year || vehicle.yearFrom || '',
    yearFrom: vehicle.yearFrom || '',
    yearTo: vehicle.yearTo || '',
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
    .replace(/\s+-\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
