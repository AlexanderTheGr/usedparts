import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, CONDITION, vehicleLabel, VSTATUS } from '../api.js';
import CategoryTree from '../components/CategoryTree.jsx';
import PartsTable from '../components/PartsTable.jsx';
import CatalogBrowser from '../components/CatalogBrowser.jsx';
import EquipmentModal from '../components/EquipmentModal.jsx';

const dot = (...xs) => xs.filter((x) => x !== undefined && x !== null && x !== '').join(' · ');

// Πόσες κατηγορίες έχουν ελληνική μετάφραση και ποιες λείπουν
function TranslationStatus({ t }) {
  const [open, setOpen] = useState(false);
  const missing = t.total - t.translated;
  return (
    <div className={`tr-status ${missing ? 'warn' : 'ok'}`}>
      Κατηγορίες στα ελληνικά (εγκεκριμένες): <b>{t.translated}</b> / {t.total}
      {missing > 0 && <> · <button className="link" onClick={() => setOpen(!open)}>{open ? 'απόκρυψη' : `${missing} ακόμα στα γερμανικά`}</button></>}
      {' · '}<Link to="/translations">Μεταφράσεις</Link>
      {open && <div className="tr-missing">{t.missing.map((m) => <span key={m} className="tag">{m}</span>)}</div>}
    </div>
  );
}

export default function VehicleDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const [v, setV] = useState(null);
  const [cats, setCats] = useState(null);
  const [catsErr, setCatsErr] = useState('');
  const [showEq, setShowEq] = useState(false);
  const [selected, setSelected] = useState(new Map());
  const [templates, setTemplates] = useState([]);
  const [opts, setOpts] = useState({ templateId: '', price: '', condition: 'used', location: '', status: 'draft' });
  const [parts, setParts] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const loadParts = useCallback(() => api(`/parts?vehicle=${id}&limit=500`).then((r) => setParts(r.items)), [id]);
  const loadCats = useCallback((refresh) => api(`/vehicles/${id}/categories${refresh ? '?refresh=1' : ''}`)
    .then((c) => { setCats(c); setCatsErr(''); })
    .catch((e) => { setCats(null); setCatsErr(e.message); }), [id]);
  const onCatalogReady = useCallback((kind) => { if (kind === 'oe') loadCats(true); }, [loadCats]);

  useEffect(() => {
    api(`/vehicles/${id}`).then(setV);
    loadCats();
    loadParts();
    api('/templates').then((t) => { setTemplates(t); const d = t.find((x) => x.isDefault); if (d) setOpts((o) => ({ ...o, templateId: d._id })); });
  }, [id, loadCats, loadParts]);

  const update = async (patch) => {
    setErr('');
    try { setV(await api(`/vehicles/${id}`, { method: 'PATCH', body: patch })); return true; } catch (e) { setErr(e.message); return false; }
  };

  const generate = async () => {
    setBusy(true); setErr(''); setMsg('');
    try {
      const r = await api(`/vehicles/${id}/parts`, {
        method: 'POST',
        body: {
          categories: [...selected.values()], templateId: opts.templateId || undefined, price: opts.price === '' ? undefined : Number(opts.price),
          condition: opts.condition, location: opts.location.trim() || undefined, status: opts.status,
        },
      });
      setMsg(`Δημιουργήθηκαν ${r.created.length} ανταλλακτικά${r.skipped ? ` (${r.skipped} υπήρχαν ήδη)` : ''}.`);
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
        <h1>{v.displayName || vehicleLabel(v)}</h1>
        <button className="btn danger" onClick={remove}>Διαγραφή</button>
      </div>

      <div className="card vhead">
        <div className="vhead-items">
          <div><span>Μάρκα / μοντέλο</span><b>{dot(v.make, v.model)}</b></div>
          <div><span>Έκδοση</span><b>{v.variant || '—'}</b></div>
          <div><span>Κατασκευή</span><b>{v.constructionDate ? new Date(v.constructionDate).toLocaleDateString('el-GR') : v.year || '—'}</b>
            {v.yearFrom && <small>παραγωγή μοντέλου {v.yearFrom}–{v.yearTo || 'σήμερα'}</small>}</div>
          <div><span>Κινητήρας</span><b>{dot(v.engine && `${v.engine} L`, v.kw && `${v.kw} kW / ${v.hp} PS`) || '—'}</b>
            {(v.engineCodes?.length || v.engineCode) && <small>κωδ. {(v.engineCodes?.length ? v.engineCodes : [v.engineCode]).join(', ')}</small>}</div>
          {v.fuel && <div><span>Καύσιμο</span><b>{v.fuel}</b></div>}
          {v.bodyType && <div><span>Αμάξωμα</span><b>{dot(v.bodyType, v.doors && `${v.doors} πόρτες`, v.seats && `${v.seats} θέσεις`)}</b></div>}
          {v.transmission && <div><span>Κιβώτιο</span><b>{v.transmission}</b></div>}
          {v.driveType && <div><span>Κίνηση</span><b>{v.driveType}</b></div>}
          {v.ktypes?.length > 0 && <div><span>KType (TecDoc)</span><b className="mono">{v.ktypes.join(', ')}</b></div>}
        </div>
        {v.equipment?.length > 0 && (
          <button className="btn" onClick={() => setShowEq(true)}>Εξοπλισμός ({v.equipment.length})</button>
        )}
      </div>
      {showEq && <EquipmentModal vehicle={v} onClose={() => setShowEq(false)} />}

      <div className="card">
        <div className="row" style={{ alignItems: 'flex-start', gap: 40 }}>
          <div className="kv" style={{ minWidth: 300 }}>
            <div>VIN</div><div><input key={v.vin || ''} defaultValue={v.vin || ''} maxLength={17} placeholder="χωρίς VIN" style={{ fontFamily: 'monospace', width: 200, textTransform: 'uppercase' }}
              onBlur={async (e) => { const val = e.target.value.trim().toUpperCase(); if (val !== (v.vin || '') && !(await update({ vin: val }))) e.target.value = v.vin || ''; }} /></div>
            <div>Καταχώρηση</div><div>{v.source === 'vin' ? 'Ταυτοποίηση VIN' : 'Επιλογή μοντέλου'} · {v.provider?.name || '—'}</div>
          </div>
          <div className="grid" style={{ flex: 1 }}>
            <label>Κατάσταση<select value={v.status} onChange={(e) => update({ status: e.target.value })}>{Object.entries(VSTATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
            <label>Έτος<input type="number" defaultValue={v.year || ''} onBlur={(e) => update({ year: e.target.value ? Number(e.target.value) : null })} /></label>
            <label>Χιλιόμετρα παραλαβής<input type="number" defaultValue={v.mileage || ''} onBlur={(e) => update({ mileage: e.target.value ? Number(e.target.value) : null })} /></label>
            <label>Χιλιόμετρα τελευταίου ΚΤΕΟ<input type="number" defaultValue={v.kteoMileage ?? ''} onBlur={(e) => update({ kteoMileage: e.target.value ? Number(e.target.value) : null })} /></label>
            <label>Χρώμα<input defaultValue={v.color || ''} onBlur={(e) => update({ color: e.target.value })} /></label>
            <label>Πινακίδα<input defaultValue={v.registration || ''} onBlur={(e) => update({ registration: e.target.value })} /></label>
            <label>Κωδ. αποθήκης<input defaultValue={v.stockNo || ''} onBlur={(e) => update({ stockNo: e.target.value })} /></label>
            <label style={{ gridColumn: '1 / -1' }}>Σημειώσεις<textarea rows={2} style={{ minHeight: 0 }} defaultValue={v.notes || ''} onBlur={(e) => e.target.value !== (v.notes || '') && update({ notes: e.target.value })} /></label>
          </div>
        </div>
      </div>
      {msg && <div className="notice">{msg}</div>}
      {err && !selected.size && <div className="error">{err}</div>}

      <div className="card">
        <h2>Κατάλογος ανταλλακτικών</h2>
        <CatalogBrowser vehicleId={id} hasVin={!!v.vin} identified={v.source === 'vin'} onReady={onCatalogReady} />
      </div>

      <div className="card">
        <div className="row spread">
          <h2>Δημιουργία καταχωρήσεων από κατηγορίες</h2>
          <button className="link" onClick={() => loadCats(true)}>Ανανέωση</button>
        </div>
        {cats?.translation?.total > 0 && <TranslationStatus t={cats.translation} />}
        {cats ? <CategoryTree categories={cats.categories} existing={cats.existing} selected={selected} onChange={setSelected} />
          : catsErr ? <div className="muted">{catsErr}</div> : <div className="muted">Φόρτωση κατηγοριών…</div>}
      </div>

      <h2>Ανταλλακτικά οχήματος ({parts.length})</h2>
      <PartsTable items={parts} reload={loadParts} showVehicle={false} />
      <div style={{ height: 70 }} />

      {selected.size > 0 && (
        <div className="sticky-bar">
          <b>{selected.size} κατηγορίες</b>
          <label>Πρότυπο τίτλου<select value={opts.templateId} onChange={(e) => setOpts({ ...opts, templateId: e.target.value })}>{templates.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}</select></label>
          <label>Αρχική τιμή €<input className="price-in" type="number" value={opts.price} onChange={(e) => setOpts({ ...opts, price: e.target.value })} /></label>
          <label>Κατάσταση είδους<select value={opts.condition} onChange={(e) => setOpts({ ...opts, condition: e.target.value })}>{Object.entries(CONDITION).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
          <label>Θέση<input style={{ width: 90 }} placeholder="π.χ. Α-12" value={opts.location} onChange={(e) => setOpts({ ...opts, location: e.target.value })} /></label>
          <label>Καταχώρηση<select value={opts.status} onChange={(e) => setOpts({ ...opts, status: e.target.value })}><option value="draft">Πρόχειρο</option><option value="active">Ενεργό</option></select></label>
          <button className="btn primary" disabled={busy} onClick={generate}>{busy ? 'Δημιουργία…' : `Δημιουργία ${selected.size} ανταλλακτικών`}</button>
          {err && <span className="error">{err}</span>}
        </div>
      )}
    </>
  );
}
