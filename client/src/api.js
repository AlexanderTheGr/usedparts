const TOKEN_KEY = 'up_token';
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = {};
  const t = getToken();
  if (t) headers.Authorization = `Bearer ${t}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(`/api${path}`, { method, headers, body: form || (body !== undefined ? JSON.stringify(body) : undefined) });
  if (res.status === 401 && path !== '/auth/login') {
    setToken(null);
    window.location.href = '/login';
    return;
  }
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text();
  if (!res.ok) throw Object.assign(new Error(data?.error || res.statusText), { status: res.status, data });
  return data;
}

export const vehicleLabel = (v) => (v ? [v.make, v.model, v.variant || v.engine, v.year || v.yearFrom].filter(Boolean).join(' ') : '');
export const photoUrl = (ph) => `/uploads/${ph.file}`;

export const STATUS = { draft: 'Πρόχειρο', active: 'Ενεργό', reserved: 'Δεσμευμένο', sold: 'Πωλήθηκε', archived: 'Αρχείο' };
export const VSTATUS = { in_stock: 'Παραλαβή', dismantling: 'Σε αποσυναρμολόγηση', dismantled: 'Αποσυναρμολογήθηκε', scrapped: 'Ανακύκλωση' };
export const CONDITION = { used: 'Μεταχειρισμένο', used_good: 'Μεταχ. άριστο', used_damaged: 'Μεταχ. με φθορές', refurbished: 'Ανακατασκευασμένο', new: 'Καινούργιο' };
