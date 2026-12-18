import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';

const Extra = ({ f, setF }) => (
  <div className="grid">
    <label>Χιλιόμετρα<input type="number" value={f.mileage || ''} onChange={(e) => setF({ ...f, mileage: e.target.value })} /></label>
    <label>Χρώμα<input value={f.color || ''} onChange={(e) => setF({ ...f, color: e.target.value })} /></label>
    <label>Πινακίδα<input value={f.registration || ''} onChange={(e) => setF({ ...f, registration: e.target.value })} /></label>
    <label>Κωδ. αποθήκης<input value={f.stockNo || ''} onChange={(e) => setF({ ...f, stockNo: e.target.value })} /></label>
    <label style={{ gridColumn: '1 / -1' }}>Σημειώσεις<textarea rows={2} style={{ minHeight: 0 }} value={f.notes || ''} onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
  </div>
);

export default function NewVehicle() {
  const nav = useNavigate();
  const [tab, setTab] = useState('vin');
  const [err, setErr] = useState('');
  const [extra, setExtra] = useState({});
  // VIN
  const [vin, setVin] = useState('');
  const [decoded, setDecoded] = useState(null);
  // χειροκίνητα
  const [makes, setMakes] = useState([]);
  const [models, setModels] = useState([]);
  const [types, setTypes] = useState([]);
  const [sel, setSel] = useState({ make: '', model: '', type: '', year: '' });

  useEffect(() => { api('/catalog/makes').then(setMakes); }, []);
  useEffect(() => { setModels([]); setTypes([]); if (sel.make) api(`/catalog/makes/${sel.make}/models`).then(setModels); }, [sel.make]);
  useEffect(() => { setTypes([]); if (sel.model) api(`/catalog/models/${sel.model}/types`).then(setTypes); }, [sel.model]);

  const decode = async () => {
    setErr(''); setDecoded(null);
    try { setDecoded(await api(`/catalog/vin/${vin.trim()}`)); } catch (e) { setErr(e.message); }
  };

  const create = async (body) => {
    setErr('');
    try {
      const v = await api('/vehicles', { method: 'POST', body: { ...extra, ...body } });
      nav(`/vehicles/${v._id}`);
    } catch (e) {
      if (e.status === 409 && e.data?.vehicle) { if (confirm(`${e.message}. Άνοιγμα;`)) nav(`/vehicles/${e.data.vehicle._id}`); }
      else setErr(e.message);
    }
  };

  const model = models.find((m) => m.id === sel.model);
  const years = model ? Array.from({ length: (model.yearTo || new Date().getFullYear()) - model.yearFrom + 1 }, (_, i) => model.yearFrom + i) : [];

  return (
    <>
      <h1>Νέο όχημα</h1>
      <div className="tabs">
        <button className={tab === 'vin' ? 'on' : ''} onClick={() => setTab('vin')}>Με αριθμό πλαισίου (VIN)</button>
        <button className={tab === 'manual' ? 'on' : ''} onClick={() => setTab('manual')}>Επιλογή οχήματος</button>
      </div>

      {tab === 'vin' && (
        <div className="card">
          <div className="row">
            <input style={{ width: 280, fontFamily: 'monospace', fontSize: 16, textTransform: 'uppercase' }} maxLength={17} placeholder="π.χ. WVWZZZAUZFW123456" value={vin} onChange={(e) => setVin(e.target.value.toUpperCase())} onKeyDown={(e) => e.key === 'Enter' && decode()} />
            <button className="btn" onClick={decode} disabled={vin.trim().length !== 17 || /[IOQ]/.test(vin)}>Αναγνώριση</button>
            <span className="muted">{vin.length}/17</span>
            {/[IOQ]/.test(vin) && <span className="error">Το VIN δεν περιέχει I, O ή Q</span>}
          </div>
          {decoded && (
            <div style={{ marginTop: 14 }}>
              <div className="kv">
                <div>Μάρκα</div><div>{decoded.vehicle.make}</div>
                <div>Μοντέλο</div><div>{decoded.vehicle.model}</div>
                <div>Έκδοση</div><div>{decoded.vehicle.variant}</div>
                <div>Έτος</div><div>{decoded.vehicle.year} <span className="muted">({decoded.vehicle.yearFrom}–{decoded.vehicle.yearTo})</span></div>
                <div>Κινητήρας</div><div>{decoded.vehicle.engine} · {decoded.vehicle.engineCode} · {decoded.vehicle.kw}kW/{decoded.vehicle.hp}hp · {decoded.vehicle.fuel}</div>
              </div>
              <h2 style={{ marginTop: 16 }}>Στοιχεία του οχήματος</h2>
              <Extra f={extra} setF={setExtra} />
              <br />
              <button className="btn primary" onClick={() => create({ vin: vin.trim() })}>Καταχώρηση οχήματος</button>
            </div>
          )}
        </div>
      )}

      {tab === 'manual' && (
        <div className="card">
          <div className="grid">
            <label>Μάρκα<select value={sel.make} onChange={(e) => setSel({ make: e.target.value, model: '', type: '', year: '' })}><option value="">—</option>{makes.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
            <label>Μοντέλο<select value={sel.model} onChange={(e) => setSel({ ...sel, model: e.target.value, type: '', year: '' })}><option value="">—</option>{models.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.yearFrom}–{m.yearTo || ''})</option>)}</select></label>
            <label>Τύπος / κινητήρας<select value={sel.type} onChange={(e) => setSel({ ...sel, type: e.target.value })}><option value="">—</option>{types.map((t) => <option key={t.id} value={t.id}>{t.name} {t.engineCode} {t.kw}kW {t.fuel}</option>)}</select></label>
            <label>Έτος<select value={sel.year} onChange={(e) => setSel({ ...sel, year: e.target.value })}><option value="">—</option>{years.map((y) => <option key={y}>{y}</option>)}</select></label>
          </div>
          <h2 style={{ marginTop: 16 }}>Στοιχεία του οχήματος</h2>
          <Extra f={extra} setF={setExtra} />
          <br />
          <button className="btn primary" disabled={!sel.type} onClick={() => create({ vehicleId: sel.type, year: sel.year ? Number(sel.year) : undefined })}>Καταχώρηση οχήματος</button>
        </div>
      )}
      {err && <div className="error">{err}</div>}
    </>
  );
}
