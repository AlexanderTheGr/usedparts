import { useCallback, useEffect, useState } from 'react';
import { api, STATUS } from '../api.js';
import PartsTable from '../components/PartsTable.jsx';

export default function Parts() {
  const [f, setF] = useState({ q: '', status: '', page: 1 });
  const [data, setData] = useState({ items: [], total: 0, limit: 50 });
  const load = useCallback(() => {
    const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v !== '')).toString();
    return api(`/parts?${qs}`).then(setData);
  }, [f]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);
  const pages = Math.max(1, Math.ceil(data.total / data.limit));
  return (
    <>
      <h1>Ανταλλακτικά</h1>
      <div className="card row">
        <input style={{ flex: 1, minWidth: 260 }} placeholder="Αναζήτηση τίτλου, SKU, OEM, VIN" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value, page: 1 })} />
        <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value, page: 1 })}>
          <option value="">Όλες οι καταστάσεις</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <span className="muted">{data.total} αποτελέσματα</span>
      </div>
      <PartsTable items={data.items} reload={load} />
      {pages > 1 && (
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn" disabled={f.page <= 1} onClick={() => setF({ ...f, page: f.page - 1 })}>‹</button>
          <span>Σελίδα {f.page} / {pages}</span>
          <button className="btn" disabled={f.page >= pages} onClick={() => setF({ ...f, page: f.page + 1 })}>›</button>
        </div>
      )}
    </>
  );
}
