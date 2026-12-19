import { useEffect, useState } from 'react';
import { api } from '../api.js';
import GraphicsBrowser from './GraphicsBrowser.jsx';
import SearchHistory, { saveSearch } from './SearchHistory.jsx';

// VIN2 (δοκιμαστικό): VIN → εκδόσεις CarKit24 → μοντέλο (επιλογή, χωρίς χρέωση) → κατηγορίες σχεδίων → κωδικοί.
// Δεν δημιουργεί όχημα ούτε ανταλλακτικά.
export default function Vin2({ initialVin = '', makeHint = '' }) {
  const [vin, setVin] = useState(initialVin);
  const [subs, setSubs] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [makes, setMakes] = useState([]);
  const [groups, setGroups] = useState([]);
  const [models, setModels] = useState([]);
  const [sel, setSel] = useState({ make: '', group: '', model: '' });
  const [match, setMatch] = useState(null);

  const vinOk = vin.length === 17 && !/[IOQ]/.test(vin);

  const run = async (v = vin) => {
    if (v.length !== 17 || /[IOQ]/.test(v) || busy) return;
    setErr(''); setSubs(null); setBusy(true);
    try {
      const list = (await api(`/catalog/vin2/${v}/subtypes`)).subTypes;
      setSubs(list);
      saveSearch('vin2', v, list.length ? list.map((t) => `${t.name}${t.ktype ? ` (KType ${t.ktype})` : ''}`).join(', ') : 'χωρίς έκδοση');
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  // μάρκες μία φορά· αν ξέρουμε τη μάρκα (πινακίδα), επιλέγεται μόνη της
  useEffect(() => {
    if (!subs || makes.length) return;
    api('/catalog/makes').then((list) => {
      setMakes(list);
      const hint = makeHint.toLowerCase().replace(/[^a-z]/g, '');
      const m = hint && list.find((x) => x.name.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '') === hint);
      if (m) setSel((s) => (s.make ? s : { make: m.id, group: '', model: '' }));
    }).catch((e) => setErr(e.message));
  }, [subs]);
  useEffect(() => { setGroups([]); setModels([]); if (sel.make) api(`/catalog/makes/${sel.make}/groups`).then(setGroups).catch((e) => setErr(e.message)); }, [sel.make]);
  useEffect(() => { setModels([]); if (sel.group) api(`/catalog/groups/${sel.group}/models`).then(setModels).catch((e) => setErr(e.message)); }, [sel.group]);
  useEffect(() => { setMatch(null); }, [sel.model]);

  const sub = subs?.[0];
  // μοντέλα που η περίοδός τους πέφτει μέσα στην περίοδο της έκδοσης πάνε πρώτα
  const fits = (m) => !sub?.yearFrom || !m.yearFrom || (m.yearFrom <= (sub.yearTo || 9999) && (m.yearTo || 9999) >= sub.yearFrom);
  const sortedModels = [...models].sort((a, b) => Number(fits(b)) - Number(fits(a)));

  return (
    <div className="card">
      <p className="muted" style={{ marginTop: 0 }}>
        Δοκιμαστική αναζήτηση στην CarKit24: εκδόσεις από το VIN, μετά κατηγορίες και κωδικοί γνησίων.
        Δεν δημιουργεί όχημα ούτε ανταλλακτικά. Οι κλήσεις με VIN στην CarKit24 μπορεί να χρεώνονται.
      </p>
      <div className="row">
        <input style={{ width: 280, fontFamily: 'monospace', fontSize: 16, textTransform: 'uppercase' }} maxLength={17} placeholder="VIN (17 χαρακτήρες)" value={vin}
          onChange={(e) => { setVin(e.target.value.toUpperCase().replace(/\s/g, '')); setSubs(null); }} onKeyDown={(e) => e.key === 'Enter' && run()} />
        <button className="btn" onClick={() => run()} disabled={!vinOk || busy}>{busy ? 'Αναζήτηση…' : 'Αναζήτηση έκδοσης'}</button>
        <span className="muted">{vin.length}/17</span>
      </div>
      <SearchHistory kind="vin2" onPick={(h) => { setVin(h.query); run(h.query); }} />
      {err && <p className="error">{err}</p>}

      {subs && (subs.length === 0 ? <p className="error">Η CarKit24 δεν βρήκε έκδοση για αυτό το VIN.</p> : (
        <>
          <h3 style={{ margin: '16px 0 6px' }}>Έκδοση από το VIN</h3>
          <table className="types">
            <thead><tr><th>Έκδοση</th><th>Κινητήρας</th><th>Ισχύς</th><th>Κωδ. κινητήρα</th><th>Παραγωγή</th><th>KType</th></tr></thead>
            <tbody>
              {subs.map((t) => (
                <tr key={t.id}>
                  <td>{t.name}{t.detailName && <div className="muted small">{t.detailName}</div>}</td>
                  <td>{t.engine ? `${t.engine} L · ${t.ccm} cc` : ''}</td>
                  <td>{t.kw ? `${t.kw} kW / ${t.hp} PS` : ''}</td>
                  <td className="mono small">{t.engineCodes.join(', ')}</td>
                  <td>{t.period}</td>
                  <td className="mono">{t.ktype}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <h3 style={{ margin: '16px 0 6px' }}>Μοντέλο</h3>
          <p className="muted" style={{ margin: '0 0 8px' }}>Η CarKit24 δεν δίνει το μοντέλο από το VIN· χρειάζεται για τις κατηγορίες. Η επιλογή δεν χρεώνει.</p>
          <div className="row">
            <select value={sel.make} onChange={(e) => setSel({ make: e.target.value, group: '', model: '' })}>
              <option value="">Μάρκα…</option>
              {makes.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
            <select value={sel.group} disabled={!sel.make} onChange={(e) => setSel({ ...sel, group: e.target.value, model: '' })}>
              <option value="">Σειρά…</option>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
            <select value={sel.model} disabled={!sel.group} onChange={(e) => setSel({ ...sel, model: e.target.value })}>
              <option value="">Μοντέλο…</option>
              {sortedModels.map((m) => <option key={m.id} value={m.id}>{m.name}{m.yearFrom ? ` (${m.yearFrom}–${m.yearTo || ''})` : ''}{fits(m) ? '' : ' · εκτός περιόδου'}</option>)}
            </select>
          </div>

          {sel.model && (
            <>
              {match === false && <p className="error">Η έκδοση του VIN δεν ανήκει σε αυτό το μοντέλο. Έλεγξε την επιλογή.</p>}
              {match === true && <p className="notice" style={{ marginTop: 10 }}>Η έκδοση του VIN ανήκει σε αυτό το μοντέλο.</p>}
              <h3 style={{ margin: '16px 0 6px' }}>Κατηγορίες και κωδικοί</h3>
              <GraphicsBrowser
                key={`${vin}:${sel.model}`}
                groupsUrl={`/catalog/vin2/${vin}/groups?mainType=${sel.model}`}
                groupUrl={(id) => `/catalog/vin2/${vin}/groups/${id}`}
                onLoad={(d) => setMatch(d.match)}
              />
            </>
          )}
        </>
      ))}
    </div>
  );
}
