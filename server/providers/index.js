/**
 * Catalog provider = η εξωτερική πηγή (API) που δίνει:
 *   checkVin(vin)                 -> { valid, possible: POSSIBLE|PARTIALLY|NOT_POSSIBLE, ... }  (δωρεάν, προαιρετικό)
 *   decodeVin(vin)                -> { vehicle, vehicleId, raw }   (ταυτοποίηση, μπορεί να χρεώνει)
 *   listMakes()                   -> [{ id, name }]
 *   listModels(makeId)            -> [{ id, name, yearFrom, yearTo }]
 *   listTypes(modelId)            -> [{ id, name, ...vehicle fields }]
 *   getVehicleType(vehicleId)     -> vehicle fields
 *   getCategories(vehicleId, vehicle)      -> δέντρο [{ id, name, children?: [...] }]
 *   getOemCodes(vehicleId, catId, vehicle) -> [{ code, brand, name }]
 *   catalogs + fetchCatalog(kind, vin, onProgress) -> { nodes, parts }   (προαιρετικό: δέντρα OE / TecDoc)
 *
 * Για να συνδεθεί το πραγματικό API φτιάχνουμε νέο αρχείο (π.χ. proparts.js)
 * με την ίδια διεπαφή και το ενεργοποιούμε με CATALOG_PROVIDER=proparts.
 */
import mock from './mock.js';
import proparts from './proparts.js';
import carkit24, { carkit24Configured } from './carkit24.js';

const providers = { mock, proparts };

export function getProvider() {
  const name = process.env.CATALOG_PROVIDER || 'mock';
  const p = providers[name];
  if (!p) throw new Error(`Άγνωστος CATALOG_PROVIDER: ${name}`);
  return p;
}

/**
 * Πάροχος για επιλογή οχήματος χωρίς VIN (μάρκα → σειρά → μοντέλο → έκδοση).
 * Με mock μένει το mock. Αλλιώς CarKit24 όταν είναι ρυθμισμένη, γιατί η ProParts δεν το επιτρέπει.
 *   listMakes() · listGroups(makeId) · listModels(groupId) · listTypes(modelId)
 *   getVehicleType(typeId, { makeId, groupId, modelId })
 */
export function getSelectionProvider() {
  const p = getProvider();
  if (p.name === 'mock') return p;
  return carkit24Configured() ? carkit24 : p;
}
