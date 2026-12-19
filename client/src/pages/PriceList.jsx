import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

const eur = (n) => (n == null ? '—' : n.toLocaleString('el-GR', { style: 'currency', currency: 'EUR' }));

// Τιμοκατάλογος aftermarket: import από Excel (1η στήλη γνήσιος κωδικός, 2η κωδικός aftermarket, 3η λιανική χωρίς ΦΠΑ)
export default function PriceList() {
  const [data, setData] = useState({ items: [], total: 0, page: 1, limit: 50, stats: {} });
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [mode, setMode] = useState('merge');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState('');
  const fileRef = useRef();

  const load = () => api(`/aftermarket?${new URLSearchParams({ q, page, limit: 50 })}`).then(setData);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [q, page]);

  const importFile = async (file) => {
    if (!file) return;
    if (mode === 'replace' && !confirm(`Αντικατάσταση: θα σβηστούν οι ${data.stats.rows || 0} υπάρχουσες τιμές και θα μπουν του αρχείου «${file.name}». Συνέχεια;`)) return;
    const form = new FormData();
    form.append('mode', mode);
    form.append('file', file);
    setBusy(true); setErr(''); setResult(null);
    try { setResult(await api('/aftermarket/import', { method: 'POST', form })); setPage(1); load(); } catch (e) { setErr(e.message); } finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  };
  const clearAll = async () => {
    if (!confirm(`Διαγραφή όλου του τιμοκαταλόγου (${data.stats.rows} γραμμές); Δεν αναιρείται.`)) return;
    await api('/aftermarket', { method: 'DELETE' }); setResult(null); load();
  };
  const pages = Math.max(1, Math.ceil(data.total / data.limit));

  return (
    <>
      <h1>Τιμοκατάλογος aftermarket</h1>
      <div className="card">
        <p className="muted" style={{ marginTop: 0 }}>
          Excel (.xlsx) ή CSV με τρεις στήλες: <b>1η</b> γνήσιος κωδικός (OEM) · <b>2η</b> κωδικός aftermarket · <b>3η</b> τιμή λιανικής <b>χωρίς ΦΠΑ</b>.
          Η πρώτη γραμμή μπορεί να είναι επικεφαλίδα. Οι κωδικοί ταιριάζουν χωρίς κενά, τελείες και παύλες.
        </p>
        <div className="row">
          <select value={mode} onChange={(e) => setMode(e.target.value)} style={{ width: 'auto' }}>
            <option value="merge">Ενημέρωση: προσθήκη νέων, αλλαγή τιμής στους υπάρχοντες</option>
            <option value="replace">Αντικατάσταση: σβήνει τον παλιό τιμοκατάλογο</option>
          </select>
          <input ref={fileRef} type="file" accept=".xlsx,.csv,.txt" style={{ display: 'none' }} onChange={(e) => importFile(e.target.files[0])} />
          <button className="btn primary" disabled={busy} onClick={() => fileRef.current.click()}>{busy ? 'Εισαγωγή…' : 'Εισαγωγή αρχείου…'}</button>
          <span className="muted">{(data.stats.rows || 0).toLocaleString('el-GR')} τιμές{data.stats.lastFile ? ` · τελευταίο αρχείο: ${data.stats.lastFile}` : ''}{data.stats.lastAt ? ` (${new Date(data.stats.lastAt).toLocaleString('el-GR')})` : ''}</span>
          {data.stats.rows > 0 && <button className="link danger" style={{ marginLeft: 'auto' }} onClick={clearAll}>Διαγραφή όλων</button>}
        </div>
        {err && <div className="error" style={{ marginTop: 10 }}>{err}</div>}
        {result && (
          <div className="notice" style={{ marginTop: 10 }}>
            Διαβάστηκαν {result.read} γραμμές · έγκυρες {result.valid} · νέες {result.inserted} · ενημερώθηκαν {result.updated}
            {result.removed ? ` · σβήστηκαν ${result.removed} παλιές` : ''}{result.skipped ? ` · παραλείφθηκαν ${result.skipped}` : ''}
            {result.bad?.length > 0 && (
              <details style={{ marginTop: 6 }}><summary>Γραμμές με πρόβλημα (πρώτες {result.bad.length})</summary>
                <ul>{result.bad.map((b) => <li key={b.line}>Γραμμή {b.line}: {b.values.map((v) => v || '∅').join(' | ')}</li>)}</ul>
              </details>
            )}
          </div>
        )}
      </div>

      <div className="card">
        <div className="row" style={{ marginBottom: 10 }}>
          <input placeholder="Αναζήτηση γνήσιου ή aftermarket κωδικού…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} style={{ width: 320 }} />
          <span className="muted">{data.total.toLocaleString('el-GR')} αποτελέσματα</span>
        </div>
        <table>
          <thead><tr><th>Γνήσιος κωδικός</th><th>Κωδικός aftermarket</th><th className="right">Λιανική χωρίς ΦΠΑ</th><th className="right">Με ΦΠΑ 24%</th><th>Αρχείο</th></tr></thead>
          <tbody>
            {data.items.map((x) => (
              <tr key={x._id}>
                <td style={{ fontFamily: 'monospace' }}>{x.oemRaw || x.oem}</td>
                <td style={{ fontFamily: 'monospace' }}>{x.amCode || '—'}</td>
                <td className="right">{eur(x.price)}</td>
                <td className="right muted">{eur(Math.round(x.price * 124) / 100)}</td>
                <td className="muted small">{x.file}</td>
              </tr>
            ))}
            {!data.items.length && <tr><td colSpan={5} className="muted">Δεν υπάρχουν τιμές{q ? ' για την αναζήτηση' : ' — κάνε εισαγωγή αρχείου'}.</td></tr>}
          </tbody>
        </table>
        {pages > 1 && (
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</button>
            <span className="muted">Σελίδα {page} / {pages}</span>
            <button className="btn" disabled={page >= pages} onClick={() => setPage(page + 1)}>›</button>
          </div>
        )}
      </div>
    </>
  );
}
