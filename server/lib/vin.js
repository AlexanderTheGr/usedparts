// Βασικός έλεγχος VIN, ανεξάρτητα από τον provider.
export function normalizeVin(vin) {
  return String(vin || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// Επιστρέφει μήνυμα λάθους ή null αν το VIN είναι αποδεκτό.
export function validateVin(vin) {
  const v = normalizeVin(vin);
  if (v.length !== 17) return 'Το VIN πρέπει να έχει 17 χαρακτήρες';
  if (/[IOQ]/.test(v)) return 'Το VIN δεν περιέχει I, O ή Q';
  return null;
}
