import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, vehicleLabel, VSTATUS } from '../api.js';
import CategoryTree from '../components/CategoryTree.jsx';
import PartsTable from '../components/PartsTable.jsx';

export default function VehicleDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const [v, setV] = useState(null);
  const [cats, setCats] = useState(null);
  const [selected, setSelected] = useState(new Map());
  const [templates, setTemplates] = useState([]);
  const [opts, setOpts] = useState({ templateId: '', price: '', status: 'draft' });
  const [parts, setParts] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const loadParts = useCallback(() => api(`/parts?vehicle=${id}&limit=500`).then((r) => setParts(r.items)), [id]);
  const loadCats = useCallback((refresh) => api(`/vehicles/${id}/categories${refresh ? '?refresh=1' : ''}`).then(setCats), [id]);

  useEffect(() => {
    api(`/vehicles/${id}`).then(setV);
    loadCats();
    loadParts();
    api('/templates').then((t) => { setTemplates(t); const d = t.find((x) => x.isDefault); if (d) setOpts((o) => ({ ...o, templateId: d._id })); });
  }, [id, loadCats, loadParts]);

  const update = async (patch) => setV(await api(`/vehicles/${id}`, { method: 'PATCH', body: patch }));

  const generate = async () => {
    setBusy(true); setErr('');
    try {
      await api(`/vehicles/${id}/parts`, {
        method: 'POST',
        body: { categories: [...selected.values()], templateId: opts.templateId || undefined, price: opts.price === '' ? undefined : Number(opts.price), status: opts.status },
      });
      setSelected(new Map());
      await Promise.all([loadCats(), loadParts(), api(`/vehicles/${id}`).then(setV)]);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  const remove = async () => {
    if (!confirm('Διαγραφή οχήματος;')) return;
    try { await api(`/vehicles/${id}`, { method: 'DELETE' }); nav('/vehicles'); } catch (e) { alert(e.message); }
  };

  if (!v) return <div className="muted">Φόρτωση…</div>;
  return (
    <>
      <div className="row spread">
        <h1>{vehicleLabel(v)}</h1>
        <button className="btn danger" onClick={remove}>Διαγραφή</button>
      </div>

      <div className="card">
        <div className="row" style={{ alignItems: 'flex-start', gap: 40 }}>
          <div className="kv" style={{ minWidth: 380 }}>
            <div>VIN</div><div style={{ fontFamily: 'monospace' }}>{v.vin || '—'}</div>
            <div>Μοντέλο</div><div>{v.make} {v.model} ({v.yearFrom}–{v.yearTo || ''})</div>
            <div>Κινητήρας</div><div>{v.engine} · {v.engineCode} · {v.kw}kW/{v.hp}hp · {v.ccm}cc · {v.fuel}</div>
            <div>Αμάξωμα</div><div>{v.bodyType}</div>
          </div>
          <div className="grid" style={{ flex: 1 }}>
            <label>Κατάσταση<select value={v.status} onChange={(e) => update({ status: e.target.value })}>{Object.entries(VSTATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label>Έτος<input type="number" defaultValue={v.year || ''} onBlur={(e) => update({ year: e.target.value ? Number(e.target.value) : null })} /></label>
            <label>Χιλιόμετρα<input type="number" defaultValue={v.mileage || ''} onBlur={(e) => update({ mileage: e.target.value ? Number(e.target.value) : null })} /></label>
            <label>Χρώμα<input defaultValue={v.color || ''} onBlur={(e) => update({ color: e.target.value })} /></label>
            <label>Πινακίδα<input defaultValue={v.registration || ''} onBlur={(e) => update({ registration: e.target.value })} /></label>
            <label>Κωδ. αποθήκης<input defaultValue={v.stockNo || ''} onBlur={(e) => update({ stockNo: e.target.value })} /></label>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="row spread">
          <h2>Κατηγορίες ανταλλακτικών</h2>
          <button className="link" onClick={() => loadCats(true)}>Ανανέωση από API</button>
        </div>
        {cats ? <CategoryTree categories={cats.categories} existing={cats.existing} selected={selected} onChange={setSelected} /> : <div className="muted">Φόρτωση κατηγοριών…</div>}
      </div>

      <h2>Ανταλλακτικά οχήματος ({parts.length})</h2>
      <PartsTable items={parts} reload={loadParts} showVehicle={false} />
      <div style={{ height: 70 }} />

      {selected.size > 0 && (
        <div className="sticky-bar">
          <b>{selected.size} κατηγορίες</b>
          <label>Πρότυπο τίτλου<select value={opts.templateId} onChange={(e) => setOpts({ ...opts, templateId: e.target.value })}>{templates.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}</select></label>
          <label>Αρχική τιμή €<input className="price-in" type="number" value={opts.price} onChange={(e) => setOpts({ ...opts, price: e.target.value })} /></label>
          <label>Κατάσταση<select value={opts.status} onChange={(e) => setOpts({ ...opts, status: e.target.value })}><option value="draft">Πρόχειρο</option><option value="active">Ενεργό</option></select></label>
          <button className="btn primary" disabled={busy} onClick={generate}>{busy ? 'Δημιουργία…' : `Δημιουργία ${selected.size} ανταλλακτικών`}</button>
          {err && <span className="error">{err}</span>}
        </div>
      )}
    </>
  );
}
