import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import Vin2 from '../components/Vin2.jsx';
import Vin3 from '../components/Vin3.jsx';
import SearchHistory, { saveSearch } from '../components/SearchHistory.jsx';

const Extra = ({ f, setF }) => (
  <div className="grid">
    <label>Χιλιόμετρα παραλαβής<input type="number" value={f.mileage || ''} onChange={(e) => setF({ ...f, mileage: e.target.value })} /></label>
    <label>Χιλιόμετρα τελευταίου ΚΤΕΟ<input type="number" value={f.kteoMileage ?? ''} onChange={(e) => setF({ ...f, kteoMileage: e.target.value })} /></label>
    <label>Χρώμα<input value={f.color || ''} onChange={(e) => setF({ ...f, color: e.target.value })} /></label>
    <label>Πινακίδα<input value={f.registration || ''} onChange={(e) => setF({ ...f, registration: e.target.value })} /></label>
    <label>Κωδ. αποθήκης<input value={f.stockNo || ''} onChange={(e) => setF({ ...f, stockNo: e.target.value })} /></label>
    <label style={{ gridColumn: '1 / -1' }}>Σημειώσεις<textarea rows={2} style={{ minHeight: 0 }} value={f.notes || ''} onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
  </div>
);

const fmtDate = (d) => d ? d.split('-').reverse().join('/') : '';
const PLATE_ROWS = [
  ['Μάρκα', 'make'], ['Μοντέλο', 'model'], ['Αριθμός πλαισίου (VIN)', 'chassis_number'],
  ['Κυβικά', (d) => d.engine_cc ? d.engine_cc + ' cc' : ''], ['Φορολογήσιμοι ίπποι', 'taxable_hp'],
  ['Χρώμα', 'color'], ['Τύπος', 'vehicle_type'], ['Χρήση', 'usage_type'],
  ['1η άδεια', (d) => fmtDate(d.first_registration_date)], ['1η άδεια εξωτερικού', (d) => fmtDate(d.first_registration_abroad_date)],
  ['Έκδοση άδειας', (d) => fmtDate(d.license_issued_date)], ['Κατάσταση', 'vehicle_status'], ['Ενεργό', 'is_active'],
  ['Ασφαλισμένο', 'is_insured'], ['Χιλιόμετρα (τελευταίο ΚΤΕΟ)', (d) => d.odometer_km != null ? d.odometer_km.toLocaleString('el-GR') + ' km' : ''],
  ['Τελευταίο ΚΤΕΟ', (d) => [fmtDate(d.kteo_inspection_date), d.kteo_inspection_type].filter(Boolean).join(' · ')],
  ['Επόμενο ΚΤΕΟ', (d) => fmtDate(d.kteo_next_due)],
];

export default function NewVehicle() {
  const nav = useNavigate();
  const [tab, setTab] = useState('plate');
  // αριθμός κυκλοφορίας → στοιχεία από opencar.data.gov.gr → VIN
  const [plate, setPlate] = useState('');
  const [plateData, setPlateData] = useState(null);
  const [err, setErr] = useState('');
  const [extra, setExtra] = useState({});
  // VIN: βήμα 1 = δωρεάν έλεγχος, βήμα 2 = ταυτοποίηση (χρέωση)
  const [vin, setVin] = useState('');
  const [check, setCheck] = useState(null);
  const [busy, setBusy] = useState('');
  // επιλογή χωρίς VIN: μάρκα → σειρά → μοντέλο → έκδοση (CarKit24)
  const [makes, setMakes] = useState(null);
  const [groups, setGroups] = useState([]);
  const [models, setModels] = useState([]);
  const [types, setTypes] = useState([]);
  const [manualErr, setManualErr] = useState('');
  const [loadingLvl, setLoadingLvl] = useState('');
  const [sel, setSel] = useState({ make: '', group: '', model: '', type: '', year: '' });

  const fetchLevel = (lvl, path, set) => {
    setManualErr(''); setLoadingLvl(lvl);
    api(path).then(set).catch((e) => setManualErr(e.message)).finally(() => setLoadingLvl(''));
  };
  useEffect(() => { if (tab === 'manual' && makes === null) fetchLevel('make', '/catalog/makes', setMakes); }, [tab, makes]);
  useEffect(() => { setGroups([]); setModels([]); setTypes([]); if (sel.make) fetchLevel('group', `/catalog/makes/${sel.make}/groups`, setGroups); }, [sel.make]);
  useEffect(() => { setModels([]); setTypes([]); if (sel.group) fetchLevel('model', `/catalog/groups/${sel.group}/models`, setModels); }, [sel.group]);
  useEffect(() => { setTypes([]); if (sel.model) fetchLevel('type', `/catalog/models/${sel.model}/types`, setTypes); }, [sel.model]);
  // mock: μία «σειρά» ανά μάρκα → επιλέγεται αυτόματα
  useEffect(() => { if (groups.length === 1 && !sel.group) setSel((s) => ({ ...s, group: groups[0].id })); }, [groups, sel.group]);

  const vinOk = vin.trim().length === 17 && !/[IOQ]/.test(vin);

  const runCheck = async (v = vin) => {
    v = v.trim();
    if (v.length !== 17 || /[IOQ]/.test(v) || busy) return;
    setErr(''); setCheck(null); setBusy('check');
    try {
      const c = await api(`/catalog/vin/${v}/check`);
      setCheck(c);
      const ex = c.existing && [c.existing.make, c.existing.model, c.existing.variant].filter(Boolean).join(' ');
      saveSearch('vin', v, ex ? `στη βάση: ${ex}` : (c.manufacturers || []).join(', ') || (c.valid === false ? 'μη έγκυρο' : ''));
    } catch (e) { setErr(e.message); }
    setBusy('');
  };

  const runPlate = async (raw = plate) => {
    const p = raw.replace(/[\s-]/g, '').toUpperCase();
    if (p.length < 3 || busy) return;
    setErr(''); setPlateData(null); setBusy('plate');
    try {
      const d = await api(`/plates/${encodeURIComponent(p)}`);
      setPlateData(d);
      saveSearch('plate', d.plate || p, [d.make, d.model, d.first_registration_date?.slice(0, 4)].filter(Boolean).join(' '));
    } catch (e) { setErr(e.message); }
    setBusy('');
  };

  // το VIN της πινακίδας περνάει στην καρτέλα VIN και γίνεται αμέσως ο δωρεάν έλεγχος
  const useVin = () => {
    const d = plateData;
    const v = String(d.chassis_number || '').toUpperCase().replace(/\s/g, '');
    setExtra((x) => ({
      ...x,
      registration: d.plate || x.registration,
      color: x.color || d.color || '',
      kteoMileage: d.odometer_km ?? x.kteoMileage ?? '',
    }));
    setVin(v); setCheck(null); setTab('vin');
    busyFree.current = v;
  };
  const busyFree = useRef('');
  useEffect(() => { if (tab === 'vin' && busyFree.current) { const v = busyFree.current; busyFree.current = ''; runCheck(v); } }, [tab]);

  const create = async (body) => {
    setErr(''); setBusy('create');
    try {
      const v = await api('/vehicles', { method: 'POST', body: { ...extra, ...body } });
      nav(`/vehicles/${v._id}`);
    } catch (e) {
      if (e.status === 409 && e.data?.vehicle) { if (confirm(`${e.message}. Άνοιγμα;`)) nav(`/vehicles/${e.data.vehicle._id}`); }
      else setErr(e.message);
    }
    setBusy('');
  };

  const canIdentify = check && check.valid && check.possible !== 'NOT_POSSIBLE' && !check.existing;

  const model = models.find((m) => m.id === sel.model);
  const type = types.find((t) => t.id === sel.type);
  const yFrom = type?.yearFrom || model?.yearFrom;
  const yTo = type?.yearTo || model?.yearTo || new Date().getFullYear();
  const years = yFrom ? Array.from({ length: Math.max(0, yTo - yFrom + 1) }, (_, i) => yTo - i) : [];
  const mainMakes = (makes || []).filter((m) => m.main);
  const otherMakes = (makes || []).filter((m) => !m.main);
  // επιλογή οχήματος: καταγραφή μόλις διαλεχτεί έκδοση (ονόματα από τις λίστες που έχουν φορτωθεί)
  useEffect(() => {
    if (!sel.type || !type) return;
    const mk = (makes || []).find((m) => m.id === sel.make)?.name;
    const label = [mk, model?.name, model?.yearFrom ? `(${model.yearFrom}–${model.yearTo || ''})` : '', type.name, type.kw ? `${type.kw} kW` : ''].filter(Boolean).join(' ');
    saveSearch('manual', JSON.stringify({ make: sel.make, group: sel.group, model: sel.model, type: sel.type }), label);
  }, [sel.type, type?.id]);
  const pickManual = (h) => {
    try { const q = JSON.parse(h.query); setSel({ make: q.make || '', group: q.group || '', model: q.model || '', type: q.type || '', year: '' }); } catch {}
  };
  const wait = (lvl) => loadingLvl === lvl ? 'Φόρτωση…' : '—';

  return (
    <>
      <h1>Νέο όχημα</h1>
      <div className="tabs">
        <button className={tab === 'plate' ? 'on' : ''} onClick={() => setTab('plate')}>Με αριθμό κυκλοφορίας</button>
        <button className={tab === 'vin' ? 'on' : ''} onClick={() => setTab('vin')}>Με αριθμό πλαισίου (VIN)</button>
        <button className={tab === 'vin2' ? 'on' : ''} onClick={() => setTab('vin2')}>VIN2</button>
        <button className={tab === 'vin3' ? 'on' : ''} onClick={() => setTab('vin3')}>VIN3</button>
        <button className={tab === 'manual' ? 'on' : ''} onClick={() => setTab('manual')}>Επιλογή οχήματος</button>
      </div>

      {tab === 'plate' && (
        <div className="card">
          <div className="row">
            <input style={{ width: 200, fontFamily: 'monospace', fontSize: 18, textTransform: 'uppercase', letterSpacing: 1 }} maxLength={12} placeholder="π.χ. ΙΚΧ1234" value={plate} autoFocus
              onChange={(e) => { setPlate(e.target.value.toUpperCase()); setPlateData(null); }} onKeyDown={(e) => e.key === 'Enter' && runPlate()} />
            <button className="btn" onClick={() => runPlate()} disabled={plate.replace(/[\s-]/g, '').length < 3 || !!busy}>{busy === 'plate' ? 'Αναζήτηση…' : 'Αναζήτηση'}</button>
            <span className="muted">Στοιχεία από το μητρώο οχημάτων (opencar.data.gov.gr), χωρίς χρέωση.</span>
          </div>
          <SearchHistory kind="plate" onPick={(h) => { setPlate(h.query); runPlate(h.query); }} />
          {plateData && (
            <div className="plate-data">
              {plateData.sample && <p className="notice">Δοκιμαστικά δεδομένα (πινακίδα δείγματος).</p>}
              {plateData.stale && <p className="notice">Το μητρώο δεν απαντά· αποθηκευμένα στοιχεία{plateData.stale !== true ? ` της ${fmtDate(plateData.stale)}` : ''}, ίσως όχι ενημερωμένα.</p>}
              <table className="kv">
                <tbody>
                  <tr><th>Πινακίδα</th><td><b>{plateData.plate}</b></td></tr>
                  {PLATE_ROWS.map(([label, k]) => {
                    const val = typeof k === 'function' ? k(plateData) : plateData[k];
                    return val || val === 0 ? <tr key={label}><th>{label}</th><td className={k === 'chassis_number' ? 'mono' : ''}>{val}</td></tr> : null;
                  })}
                </tbody>
              </table>
              <div className="row" style={{ marginTop: 12 }}>
                {plateData.chassis_number
                  ? <><button className="btn primary" onClick={useVin}>Συνέχεια με το VIN →</button>
                      <span className="muted">Περνάει το VIN στην καρτέλα «Αριθμός πλαισίου» και κάνει τον δωρεάν έλεγχο.</span></>
                  : <span className="error">Το μητρώο δεν έδωσε αριθμό πλαισίου. Συνέχισε με «Επιλογή οχήματος».</span>}
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'vin' && (
        <div className="card">
          <div className="steps">
            <span className={!check ? 'on' : 'done'}>1. Έλεγχος VIN <small>(δωρεάν)</small></span>
            <span className={canIdentify ? 'on' : ''}>2. Ταυτοποίηση οχήματος <small>(χρέωση 1 VIN)</small></span>
          </div>
          <div className="row">
            <input style={{ width: 280, fontFamily: 'monospace', fontSize: 16, textTransform: 'uppercase' }} maxLength={17} placeholder="π.χ. WVWZZZAUZFW123456" value={vin}
              onChange={(e) => { setVin(e.target.value.toUpperCase().replace(/\s/g, '')); setCheck(null); }} onKeyDown={(e) => e.key === 'Enter' && runCheck()} />
            <button className="btn" onClick={() => runCheck()} disabled={!vinOk || !!busy}>{busy === 'check' ? 'Έλεγχος…' : 'Έλεγχος VIN'}</button>
            <span className="muted">{vin.length}/17</span>
            {/[IOQ]/.test(vin) && <span className="error">Το VIN δεν περιέχει I, O ή Q</span>}
          </div>
          <SearchHistory kind="vin" onPick={(h) => { setVin(h.query); setCheck(null); runCheck(h.query); }} />

          {check && (
            <div className={`vincheck ${check.existing ? 'warn' : check.possible === 'NOT_POSSIBLE' || !check.valid ? 'bad' : check.possible === 'PARTIALLY' ? 'warn' : 'ok'}`}>
              {check.existing ? (
                <>Το όχημα υπάρχει ήδη στη βάση: <b>{[check.existing.make, check.existing.model, check.existing.variant].filter(Boolean).join(' ')}</b>.{' '}
                  <button className="link" onClick={() => nav(`/vehicles/${check.existing._id}`)}>Άνοιγμα οχήματος</button> (χωρίς νέα χρέωση)</>
              ) : !check.valid ? (
                <>Μη έγκυρο VIN σύμφωνα με τον πάροχο.</>
              ) : check.possible === 'NOT_POSSIBLE' ? (
                <>Το VIN <b>δεν μπορεί</b> να ταυτοποιηθεί{check.reason ? `: ${check.reason}` : ''}. Δεν θα γίνει χρέωση.</>
              ) : (
                <>
                  {check.possible === 'PARTIALLY' ? 'Το VIN μπορεί να ταυτοποιηθεί μερικώς.' : 'Το VIN μπορεί να ταυτοποιηθεί.'}
                  {check.manufacturers?.length > 0 && <> Κατασκευαστής: <b>{check.manufacturers.join(', ')}</b>.</>}
                  {check.possibleFromYear && <span className="muted"> (ταυτοποίηση από το {check.possibleFromYear} και μετά)</span>}
                </>
              )}
            </div>
          )}

          {canIdentify && (
            <div style={{ marginTop: 14 }}>
              <h2>Στοιχεία του οχήματος <span className="muted" style={{ fontWeight: 400 }}>(προαιρετικά, αλλάζουν και μετά)</span></h2>
              <Extra f={extra} setF={setExtra} />
              <br />
              <div className="row">
                <button className="btn primary" disabled={!!busy} onClick={() => create({ vin: vin.trim() })}>
                  {busy === 'create' ? 'Ταυτοποίηση…' : 'Ταυτοποίηση & καταχώρηση οχήματος'}
                </button>
                <span className="muted">Χρεώνει μία αναζήτηση VIN στον πάροχο.</span>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'vin2' && <Vin2 initialVin={vin || String(plateData?.chassis_number || '').toUpperCase()} makeHint={plateData?.make || ''} />}

      {tab === 'vin3' && <Vin3 initialVin={vin || String(plateData?.chassis_number || '').toUpperCase()} />}

      {tab === 'manual' && (
        <div className="card">
          <SearchHistory kind="manual" labelOnly onPick={pickManual} />
          <div className="grid">
            <label>Μάρκα
              <select value={sel.make} onChange={(e) => setSel({ make: e.target.value, group: '', model: '', type: '', year: '' })}>
                <option value="">{makes === null ? 'Φόρτωση…' : '—'}</option>
                {mainMakes.length > 0 && <optgroup label="Κύριες μάρκες">{mainMakes.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>}
                {otherMakes.length > 0 && <optgroup label={mainMakes.length ? 'Λοιπές' : 'Μάρκες'}>{otherMakes.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</optgroup>}
              </select>
            </label>
            <label>Σειρά
              <select value={sel.group} disabled={!sel.make} onChange={(e) => setSel({ ...sel, group: e.target.value, model: '', type: '', year: '' })}>
                <option value="">{wait('group')}</option>
                {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </label>
            <label>Μοντέλο
              <select value={sel.model} disabled={!sel.group} onChange={(e) => setSel({ ...sel, model: e.target.value, type: '', year: '' })}>
                <option value="">{wait('model')}</option>
                {models.map((m) => <option key={m.id} value={m.id}>{m.name}{m.yearFrom ? ` (${m.yearFrom}–${m.yearTo || ''})` : ''}</option>)}
              </select>
            </label>
            <label>Έτος
              <select value={sel.year} disabled={!sel.type} onChange={(e) => setSel({ ...sel, year: e.target.value })}>
                <option value="">—</option>
                {years.map((y) => <option key={y}>{y}</option>)}
              </select>
            </label>
          </div>

          {sel.model && (
            <div style={{ marginTop: 14 }}>
              <h2>Έκδοση / κινητήρας {loadingLvl === 'type' && <span className="muted" style={{ fontWeight: 400 }}>φόρτωση…</span>}</h2>
              {types.length > 0 && (
                <table className="types">
                  <thead><tr><th></th><th>Έκδοση</th><th>Κινητήρας</th><th>Ισχύς</th><th>Κωδ. κινητήρα</th><th>Παραγωγή</th><th>KType</th></tr></thead>
                  <tbody>
                    {types.map((t) => (
                      <tr key={t.id} className={sel.type === t.id ? 'sel' : ''} onClick={() => setSel({ ...sel, type: t.id, year: '' })}>
                        <td><input type="radio" name="type" checked={sel.type === t.id} onChange={() => setSel({ ...sel, type: t.id, year: '' })} /></td>
                        <td>{t.name}{t.detailName && <div className="muted small">{t.detailName}</div>}</td>
                        <td>{t.engine ? `${t.engine} L` : '—'}{t.ccm ? <span className="muted small"> · {t.ccm} cc</span> : null}</td>
                        <td>{t.kw ? `${t.kw} kW / ${t.hp} PS` : '—'}</td>
                        <td className="mono small">{(t.engineCodes?.length ? t.engineCodes : [t.engineCode]).filter(Boolean).join(', ') || '—'}</td>
                        <td className="small">{t.period || (t.yearFrom ? `${t.yearFrom}–${t.yearTo || ''}` : '—')}</td>
                        <td className="mono small">{t.ktype || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              {!types.length && loadingLvl !== 'type' && !manualErr && <div className="muted">Δεν βρέθηκαν εκδόσεις.</div>}
            </div>
          )}

          {sel.type && (
            <>
              <h2 style={{ marginTop: 16 }}>Στοιχεία του οχήματος <span className="muted" style={{ fontWeight: 400 }}>(προαιρετικά)</span></h2>
              <Extra f={extra} setF={setExtra} />
              <br />
              <div className="row">
                <button className="btn primary" disabled={!!busy}
                  onClick={() => create({ vehicleId: sel.type, makeId: sel.make, groupId: sel.group, modelId: sel.model, year: sel.year ? Number(sel.year) : undefined })}>
                  {busy === 'create' ? 'Καταχώρηση…' : 'Καταχώρηση οχήματος'}
                </button>
                <span className="muted">Χωρίς χρέωση VIN. Χωρίς VIN δεν υπάρχει γνήσιο δέντρο με κωδικούς του συγκεκριμένου οχήματος.</span>
              </div>
            </>
          )}
          {manualErr && <div className="error">{manualErr}</div>}
        </div>
      )}
      {err && <div className="error">{err}</div>}
    </>
  );
}
