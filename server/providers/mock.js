// Ψεύτικα δεδομένα για ανάπτυξη μέχρι να συνδεθεί το πραγματικό API.

const MAKES = [
  { id: 'vw', name: 'VOLKSWAGEN' },
  { id: 'toyota', name: 'TOYOTA' },
  { id: 'opel', name: 'OPEL' },
];
const MODELS = {
  vw: [
    { id: 'vw-golf7', name: 'GOLF VII (5G1)', yearFrom: 2012, yearTo: 2020 },
    { id: 'vw-polo6r', name: 'POLO (6R1)', yearFrom: 2009, yearTo: 2017 },
  ],
  toyota: [{ id: 'toyota-yaris3', name: 'YARIS (P13)', yearFrom: 2010, yearTo: 2020 }],
  opel: [{ id: 'opel-corsad', name: 'CORSA D (S07)', yearFrom: 2006, yearTo: 2014 }],
};
const TYPES = {
  'vw-golf7': [
    { id: 't-1001', name: '1.6 TDI', engine: '1.6 TDI', engineCode: 'CLHA', fuel: 'Diesel', kw: 77, hp: 105, ccm: 1598, bodyType: 'Hatchback' },
    { id: 't-1002', name: '1.4 TSI', engine: '1.4 TSI', engineCode: 'CPTA', fuel: 'Βενζίνη', kw: 103, hp: 140, ccm: 1395, bodyType: 'Hatchback' },
  ],
  'vw-polo6r': [{ id: 't-1101', name: '1.2', engine: '1.2', engineCode: 'CGPA', fuel: 'Βενζίνη', kw: 51, hp: 70, ccm: 1198, bodyType: 'Hatchback' }],
  'toyota-yaris3': [{ id: 't-2001', name: '1.33 VVT-i', engine: '1.33 VVT-i', engineCode: '1NR-FE', fuel: 'Βενζίνη', kw: 73, hp: 99, ccm: 1329, bodyType: 'Hatchback' }],
  'opel-corsad': [{ id: 't-3001', name: '1.2', engine: '1.2', engineCode: 'Z12XEP', fuel: 'Βενζίνη', kw: 59, hp: 80, ccm: 1229, bodyType: 'Hatchback' }],
};

const CATEGORIES = [
  { id: '100', name: 'Κινητήρας', children: [
    { id: '101', name: 'Κινητήρας κομπλέ' }, { id: '102', name: 'Κεφαλή κυλίνδρων' }, { id: '103', name: 'Μίζα' },
    { id: '104', name: 'Δυναμό' }, { id: '105', name: 'Turbo' }, { id: '106', name: 'Μπεκ ψεκασμού' },
    { id: '107', name: 'Πεταλούδα γκαζιού' }, { id: '108', name: 'Εγκέφαλος κινητήρα (ECU)' },
  ] },
  { id: '200', name: 'Μετάδοση', children: [
    { id: '201', name: 'Σασμάν' }, { id: '202', name: 'Ημιαξόνιο εμπρός αριστερό' }, { id: '203', name: 'Ημιαξόνιο εμπρός δεξί' },
    { id: '204', name: 'Συμπλέκτης σετ' }, { id: '205', name: 'Βολάν' },
  ] },
  { id: '300', name: 'Αμάξωμα', children: [
    { id: '301', name: 'Καπό εμπρός' }, { id: '302', name: 'Προφυλακτήρας εμπρός' }, { id: '303', name: 'Προφυλακτήρας πίσω' },
    { id: '304', name: 'Φτερό εμπρός αριστερό' }, { id: '305', name: 'Φτερό εμπρός δεξί' }, { id: '306', name: 'Πόρτα εμπρός αριστερή' },
    { id: '307', name: 'Πόρτα εμπρός δεξιά' }, { id: '308', name: 'Τζαμόπορτα' }, { id: '309', name: 'Καθρέπτης αριστερός' },
    { id: '310', name: 'Καθρέπτης δεξιός' }, { id: '311', name: 'Μετώπη' },
  ] },
  { id: '400', name: 'Φωτισμός', children: [
    { id: '401', name: 'Φανάρι εμπρός αριστερό' }, { id: '402', name: 'Φανάρι εμπρός δεξί' },
    { id: '403', name: 'Φανάρι πίσω αριστερό' }, { id: '404', name: 'Φανάρι πίσω δεξί' }, { id: '405', name: 'Προβολέας ομίχλης' },
  ] },
  { id: '500', name: 'Ψύξη / Κλιματισμός', children: [
    { id: '501', name: 'Ψυγείο νερού' }, { id: '502', name: 'Ψυγείο A/C' }, { id: '503', name: 'Κομπρεσέρ A/C' }, { id: '504', name: 'Βεντιλατέρ' },
  ] },
  { id: '600', name: 'Ανάρτηση / Διεύθυνση', children: [
    { id: '601', name: 'Αμορτισέρ εμπρός' }, { id: '602', name: 'Ψαλίδι εμπρός αριστερό' }, { id: '603', name: 'Ψαλίδι εμπρός δεξί' },
    { id: '604', name: 'Κρεμαγιέρα' }, { id: '605', name: 'Ακραξόνιο εμπρός αριστερό' }, { id: '606', name: 'Ακραξόνιο εμπρός δεξί' },
  ] },
  { id: '700', name: 'Ηλεκτρικά', children: [
    { id: '701', name: 'Καντράν' }, { id: '702', name: 'Ασφαλειοθήκη' }, { id: '703', name: 'Διακόπτης παραθύρων' },
    { id: '704', name: 'Γρύλος παραθύρου εμπρός αριστερός' }, { id: '705', name: 'Μοτέρ υαλοκαθαριστήρων' },
  ] },
  { id: '800', name: 'Εσωτερικό', children: [
    { id: '801', name: 'Ταμπλό' }, { id: '802', name: 'Αερόσακος οδηγού' }, { id: '803', name: 'Καθίσματα σετ' }, { id: '804', name: 'Τιμόνι' },
  ] },
];

const findType = (id) => {
  for (const [modelId, types] of Object.entries(TYPES)) {
    const t = types.find((x) => x.id === id);
    if (t) {
      const makeId = Object.keys(MODELS).find((m) => MODELS[m].some((x) => x.id === modelId));
      const model = MODELS[makeId].find((x) => x.id === modelId);
      const make = MAKES.find((m) => m.id === makeId);
      return { make: make.name, model: model.name, yearFrom: model.yearFrom, yearTo: model.yearTo, variant: t.name, ...t };
    }
  }
  return null;
};

// ντετερμινιστικό "hash" για σταθερούς ψεύτικους κωδικούς
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

const WMI = { WVW: 't-1001', WV1: 't-1002', VNK: 't-2001', SB1: 't-2001', W0L: 't-3001' };

export default {
  name: 'mock',

  async checkVin(vin) {
    const v = vin.toUpperCase();
    return { vin: v, valid: /^[A-HJ-NPR-Z0-9]{17}$/.test(v), possible: 'POSSIBLE', possibleFromYear: null, reason: null, manufacturers: [], wmi: v.slice(0, 3) };
  },

  async decodeVin(vin) {
    const v = vin.toUpperCase();
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(v)) throw Object.assign(new Error('Μη έγκυρο VIN (17 χαρακτήρες, χωρίς I/O/Q)'), { status: 400 });
    const typeId = WMI[v.slice(0, 3)] || ['t-1001', 't-1002', 't-1101', 't-2001', 't-3001'][hash(v) % 5];
    const t = findType(typeId);
    // 10ος χαρακτήρας = έτος μοντέλου
    const yc = 'ABCDEFGHJKLMNPRSTVWXY123456789';
    const idx = yc.indexOf(v[9]);
    let year = idx >= 0 ? 2010 + idx : undefined;
    if (year && year > 2039) year -= 30;
    if (year && (year < t.yearFrom || year > t.yearTo)) year = t.yearFrom;
    const { id, name, ...fields } = t;
    return { vehicleId: id, vehicle: { ...fields, year }, raw: { mock: true, vin: v } };
  },

  async listMakes() { return MAKES; },
  // το mock δεν έχει σειρές: μία «σειρά» ανά μάρκα με id = id μάρκας
  async listGroups(makeId) { return MODELS[makeId] ? [{ id: makeId, name: 'Όλα τα μοντέλα' }] : []; },
  async listModels(makeId) { return MODELS[makeId] || []; },
  async listTypes(modelId) { return TYPES[modelId] || []; },
  async getVehicleType(vehicleId) {
    const t = findType(vehicleId);
    if (!t) return null;
    const { id, name, ...fields } = t;
    return fields;
  },

  async getCategories() {
    return structuredClone(CATEGORIES);
  },

  async getOemCodes(vehicleId, categoryId) {
    const h = hash(vehicleId + ':' + categoryId);
    const n = (h % 2) + 1;
    return Array.from({ length: n }, (_, i) => {
      const x = hash(String(h + i));
      return { code: `${(x % 900) + 100}${String.fromCharCode(65 + (x % 26))}${(x % 9000) + 1000}${String.fromCharCode(65 + ((x >> 5) % 26))}`, brand: 'OE' };
    });
  },
};
