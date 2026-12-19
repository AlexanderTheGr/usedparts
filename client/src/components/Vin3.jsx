import { useState } from 'react';
import { api } from '../api.js';
import SearchHistory, { saveSearch } from './SearchHistory.jsx';

// VIN3 (δοκιμαστικό): TecAlliance VIN Global. Δείχνει ό,τι επιστρέφει, χωρίς να δημιουργεί όχημα.
const ym = (s) => (s && s.length >= 6 ? `${s.slice(4, 6)}/${s.slice(0, 4)}` : s);
const ymd = (s) => (s && s.length === 8 ? `${s.slice(6)}/${s.slice(4, 6)}/${s.slice(0, 4)}` : s);
const range = (a, b, unit) => (a == null ? null : (b != null && b !== a ? `${a}–${b}` : `${a}`) + (unit ? ` ${unit}` : ''));
const yesNo = (b) => (b == null ? null : b ? 'Ναι' : 'Όχι');
const minMax = (a, b, unit) => range(a, b, unit);

const INFO = [
  ['Μάρκα', (v) => v.make], ['Μοντέλο', (v) => v.fullModel || v.model], ['Αμάξωμα', (v) => v.bodyName],
  ['Πόρτες', (v) => v.numberOfDoors], ['Ενέργεια / καύσιμο', (v) => v.energy],
  ['Κυβικά', (v) => (v.ccm ? `${v.ccm} cc (${v.capacityLiters} L)` : null)], ['Ισχύς', (v) => (v.powerKW ? `${v.powerKW} kW / ${v.powerHP} PS` : null)],
  ['Περίοδος πώλησης', (v) => [ym(v.salesStartDate), ym(v.salesEndDate)].filter(Boolean).join(' – ')],
  ['Κίνηση', (v) => v.driveType], ['Διάταξη αξόνων', (v) => v.axleConfiguration], ['Φίλτρο σωματιδίων', (v) => yesNo(v.particleFilter)],
  ['Διαστάσεις (Μ×Π×Υ)', (v) => (v.length ? `${v.length} × ${v.width} × ${v.height} mm` : null)],
  ['KType', (v) => v.ktype], ['NType', (v) => v.ntype], ['Τελευταία ταξινόμηση', (v) => ymd(v.lastRegistrationDate)],
  ['Περιορισμός για τη χώρα', (v) => (v.restrictedForCurrentCountry ? 'Ναι' : null)],
];
const ENGINE = [
  ['Κωδικός', (e) => e.code], ['Τύπος', (e) => e.type], ['Καύσιμο', (e) => e.fuel], ['Έκδοση', (e) => e.version],
  ['Κυβικά', (e) => (e.ccm ? `${e.ccm} cc` : null)], ['Ισχύς', (e) => (e.powerKWFrom ? `${range(e.powerKWFrom, e.powerKWTo, 'kW')} / ${range(e.powerHPFrom, e.powerHPTo, 'PS')}` : null)],
  ['Ροπή', (e) => (e.torque ? `${e.torque} Nm` : null)], ['Κύλινδροι', (e) => [e.cylinders, e.cylindersArrangement].filter(Boolean).join(' · ')],
  ['Βαλβίδες ανά κύλινδρο', (e) => e.valvesPerCylinder], ['Turbo', (e) => e.numberOfTurbo], ['Ψεκασμός', (e) => e.injectionType],
  ['Κατασκευαστής ψεκασμού', (e) => e.injectionSystemMaker], ['Θέση', (e) => e.position], ['Start/Stop', (e) => yesNo(e.startAndStop)], ['AdBlue', (e) => yesNo(e.adBlue)],
  ['Κλάση καυσαερίων', (e) => e.environmental?.euroStandard], ['Περιβαλλοντική σήμανση', (e) => e.environmental?.environmentalLabel],
  ['CO2 (μικτό / πόλη / εκτός)', (e) => (e.environmental?.combinedCO2 ? [e.environmental.combinedCO2, e.environmental.urbanCO2, e.environmental.extraUrbanCO2].map((x) => x ?? '—').join(' / ') + ' g/km' : null)],
  ['Κατανάλωση (μικτή / πόλη / εκτός)', (e) => (e.environmental?.combinedFuelConsumption ? [e.environmental.combinedFuelConsumption, e.environmental.urbanFuelConsumption, e.environmental.extraUrbanFuelConsumption].map((x) => x ?? '—').join(' / ') + ' l/100km' : null)],
  ['Κατανάλωση WLTP', (e) => (e.environmental?.wltpCombinedFuelConsumption ? `${e.environmental.wltpCombinedFuelConsumption} l/100km` : null)],
];
const GEARBOX = [['Κωδικός', (g) => g.code], ['Τύπος', (g) => g.type], ['Ταχύτητες', (g) => g.numberOfGears], ['Μετάδοση', (g) => g.transmission]];
const BRAKES = [['Τύπος', (b) => b.type], ['Σύστημα', (b) => b.system], ['Πίσω', (b) => b.rearSystem || b.backSystem]];
const FLUIDS = [
  ['Ρεζερβουάρ', (f) => (f.fuelTankCapacity ? `${f.fuelTankCapacity} L` : null)],
  ['Λάδι κινητήρα', (f) => [minMax(f.engineOilCapacityMin, f.engineOilCapacityMax, 'L'), f.engineOilViscosity, f.engineOilAcea, f.engineOilStandard].filter(Boolean).join(' · ')],
  ['Ψυκτικό', (f) => [minMax(f.engineCoolantCapacityMin, f.engineCoolantCapacityMax, 'L'), f.engineCoolantType].filter(Boolean).join(' · ')],
  ['Λάδι κιβωτίου', (f) => [minMax(f.gearboxOilCapacityMin, f.gearboxOilCapacityMax, 'L'), f.gearboxOilViscosity, f.gearboxOilStandard].filter(Boolean).join(' · ')],
  ['Υγρό φρένων', (f) => [f.brakeFluidCapacity ? `${f.brakeFluidCapacity} L` : null, f.brakeFluidStandard].filter(Boolean).join(' · ')],
];
// το fullModel συνήθως αρχίζει ήδη με τη μάρκα
const title = (vi = {}) => { const m = vi.fullModel || vi.model || ''; return vi.make && !m.toUpperCase().startsWith(vi.make.toUpperCase()) ? `${vi.make} ${m}` : m; };
const tyre = (w, r, d, l, s) => (w ? `${w}/${r} R${d}${l ? ` ${l}${s || ''}` : ''}` : null);

// γνωστά πεδία με ετικέτα + ό,τι άλλο έρθει (για να μη χαθεί τίποτα)
function KV({ rows, obj }) {
  if (!obj) return null;
  const out = rows.map(([label, f]) => [label, f(obj)]).filter(([, v]) => v !== null && v !== undefined && v !== '');
  if (!out.length) return <p className="muted">Δεν δόθηκαν στοιχεία.</p>;
  return (
    <table className="kv"><tbody>
      {out.map(([label, v]) => <tr key={label}><th>{label}</th><td>{String(v)}</td></tr>)}
    </tbody></table>
  );
}

export default function Vin3({ initialVin = '' }) {
  const [vin, setVin] = useState(initialVin);
  const [country, setCountry] = useState('GR');
  const [lang, setLang] = useState('el');
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [showRaw, setShowRaw] = useState(false);
  const vinOk = vin.length === 17 && !/[IOQ]/.test(vin);

  const run = async (v = vin) => {
    if (v.length !== 17 || /[IOQ]/.test(v) || busy) return;
    setErr(''); setData(null); setBusy(true);
    try {
      const d = await api(`/catalog/vin3/${v}?country=${country}&lang=${lang}`);
      setData(d);
      const vi = d.vehicles?.[0]?.vehicleInformation;
      saveSearch('vin3', v, vi ? `${title(vi)}${vi.ktype ? ` · KType ${vi.ktype}` : ''}` : 'χωρίς όχημα');
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  return (
    <div className="card">
      <p className="muted" style={{ marginTop: 0 }}>
        Δοκιμαστική αναζήτηση στην TecAlliance (VIN Global): KType και αναλυτικά στοιχεία από το TecDoc.
        Κάθε νέο VIN μάλλον χρεώνει ένα click· το ίδιο VIN δεν ξαναζητείται για 30 ημέρες.
      </p>
      <div className="row">
        <input style={{ width: 280, fontFamily: 'monospace', fontSize: 16, textTransform: 'uppercase' }} maxLength={17} placeholder="VIN (17 χαρακτήρες)" value={vin}
          onChange={(e) => { setVin(e.target.value.toUpperCase().replace(/\s/g, '')); setData(null); }} onKeyDown={(e) => e.key === 'Enter' && run()} />
        <select value={country} onChange={(e) => setCountry(e.target.value)} title="Χώρα">
          {['GR', 'DE', 'IT', 'FR', 'GB', 'ES', 'NL', 'AT', 'BE'].map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={lang} onChange={(e) => setLang(e.target.value)} title="Γλώσσα">
          <option value="el">Ελληνικά</option><option value="en">English</option><option value="de">Deutsch</option>
        </select>
        <button className="btn" onClick={() => run()} disabled={!vinOk || busy}>{busy ? 'Αναζήτηση…' : 'Αναζήτηση VIN3'}</button>
        <span className="muted">{vin.length}/17</span>
      </div>
      <SearchHistory kind="vin3" onPick={(h) => { setVin(h.query); run(h.query); }} />
      {err && <p className="error">{err}</p>}

      {data && (
        <>
          {data.lastClickCount != null && <p className="muted" style={{ margin: '10px 0 0' }}>Υπόλοιπο clicks στο πακέτο: <b>{data.lastClickCount}</b></p>}
          {!data.vehicles?.length && <p className="error">Δεν βρέθηκε όχημα.</p>}
          {(data.vehicles || []).map((v, i) => (
            <div key={i} className="vin3-vehicle">
              <h3>{data.vehicles.length > 1 ? `${i + 1}. ` : ''}{title(v.vehicleInformation)}</h3>
              <div className="vin3-grid">
                <section><h4>Όχημα</h4><KV rows={INFO} obj={v.vehicleInformation} /></section>
                {(v.engine || []).map((e, k) => <section key={k}><h4>Κινητήρας{v.engine.length > 1 ? ` ${k + 1}` : ''}</h4><KV rows={ENGINE} obj={e} /></section>)}
                <section>
                  <h4>Ελαστικά</h4>
                  {v.tyres?.length ? (
                    <table className="kv"><tbody>
                      {v.tyres.map((t, k) => {
                        const f = tyre(t.frontWidth, t.frontRatio, t.frontRadial, t.frontLoad, t.frontSpeed);
                        const r = tyre(t.rearWidth, t.rearRatio, t.rearRadial, t.rearLoad, t.rearSpeed);
                        return <tr key={k}><th>{v.tyres.length > 1 ? `Επιλογή ${k + 1}` : 'Διάσταση'}</th><td>{f === r || !r ? f : `Εμπρός ${f} · Πίσω ${r}`}</td></tr>;
                      })}
                    </tbody></table>
                  ) : <p className="muted">Δεν δόθηκαν στοιχεία.</p>}
                </section>
                {v.gearbox && <section><h4>Κιβώτιο</h4><KV rows={GEARBOX} obj={v.gearbox} /></section>}
                {v.brakes && <section><h4>Φρένα</h4><KV rows={BRAKES} obj={v.brakes} /></section>}
                {v.fluids && <section><h4>Υγρά</h4><KV rows={FLUIDS} obj={v.fluids} /></section>}
                {v.axles?.length > 0 && <section><h4>Άξονες</h4>{v.axles.map((a, k) => (
                  <KV key={k} rows={[['Θέση', (x) => x.position?.join(', ')], ['Τύπος', (x) => [x.style, x.type].filter(Boolean).join(' · ')], ['Στήριξη τροχού', (x) => x.wheelMounting], ['Φορτίο', (x) => range(x.maxLoadFrom, x.maxLoadTo, 'kg')], ['Μεταξόνιο', (x) => x.wheelBase?.join(', ')]]} obj={a} />
                ))}</section>}
              </div>
            </div>
          ))}
          <p style={{ marginTop: 12 }}><button className="btn" onClick={() => setShowRaw(!showRaw)}>{showRaw ? 'Απόκρυψη' : 'Όλη η απάντηση (JSON)'}</button></p>
          {showRaw && <pre className="vin3-raw">{JSON.stringify(data, null, 2)}</pre>}
        </>
      )}
    </div>
  );
}
