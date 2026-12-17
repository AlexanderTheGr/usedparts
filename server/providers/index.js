/**
 * Catalog provider = η εξωτερική πηγή (API) που δίνει:
 *   decodeVin(vin)                -> { vehicle, vehicleId, raw }
 *   listMakes()                   -> [{ id, name }]
 *   listModels(makeId)            -> [{ id, name, yearFrom, yearTo }]
 *   listTypes(modelId)            -> [{ id, name, ...vehicle fields }]
 *   getVehicleType(vehicleId)     -> vehicle fields
 *   getCategories(vehicleId)      -> δέντρο [{ id, name, children?: [...] }]
 *   getOemCodes(vehicleId, catId) -> [{ code, brand, name }]
 *
 * Για να συνδεθεί το πραγματικό API φτιάχνουμε νέο αρχείο (π.χ. tecdoc.js)
 * με την ίδια διεπαφή και το ενεργοποιούμε με CATALOG_PROVIDER=tecdoc.
 */
import mock from './mock.js';

const providers = { mock };

export function getProvider() {
  const name = process.env.CATALOG_PROVIDER || 'mock';
  const p = providers[name];
  if (!p) throw new Error(`Άγνωστος CATALOG_PROVIDER: ${name}`);
  return p;
}
