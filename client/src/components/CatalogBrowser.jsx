import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import GraphicsBrowser from './GraphicsBrowser.jsx';
import ModelTree from './ModelTree.jsx';

const KINDS = [
  { key: 'oe', label: 'Γνήσιο δέντρο (OE)' },
  { key: 'tecdoc', label: 'Aftermarket δέντρο (TecDoc)' },
  { key: 'graphics', label: 'Σχέδια (CarKit24)' },
];
// όχημα από επιλογή μοντέλου (χωρίς ταυτοποίηση VIN)
const MODEL_KINDS = [
  { key: 'model', label: 'Δέντρο μοντέλου' },
  { key: 'graphics', label: 'Σχέδια (CarKit24)' },
];
const eur = (n) => (n == null ? '—' : `${n.toFixed(2)} €`);

function useCatalog(vehicleId, kind, active, autoLoad) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const timer = useRef();

  const load = useCallback(async () => {
    clearTimeout(timer.current);
    try {
      const d = await api(`/vehicles/${vehicleId}/catalog/${kind}`);
      setData(d); setErr('');
      if (d.status === 'loading') timer.current = setTimeout(load, 2000);
      return d;
    } catch (e) { setErr(e.message); return null; }
  }, [vehicleId, kind]);

  const start = useCallback(async (refresh, confirmCharge) => {
    setErr('');
    try {
      await api(`/vehicles/${vehicleId}/catalog/${kind}/load`, { method: 'POST', body: { refresh: !!refresh, confirmCharge: !!confirmCharge } });
      setData((d) => ({ ...(d || {}), status: 'loading', progress: { done: 0, total: 0 } }));
      timer.current = setTimeout(load, 1000);
    } catch (e) { setErr(e.message); }
  }, [vehicleId, kind, load]);

  useEffect(() => {
    if (!active || data) return;
    // αυτόματη φόρτωση μόνο για οχήματα που ταυτοποιήθηκαν με VIN (το VIN έχει ήδη χρεωθεί)
    load().then((d) => { if (autoLoad && d?.status === 'none' && d.supported) start(); });
  }, [active, data, load, start, autoLoad]);
  useEffect(() => () => clearTimeout(timer.current), []);

  return { data, err, start };
}

function PartsTable({ parts, kind }) {
  if (!parts.length) return <div className="muted" style={{ padding: 12 }}>Κανένα ανταλλακτικό.</div>;
  return (
    <table className="cat-parts">
      <thead>
        <tr><th>Κωδικός OE</th><th>Ονομασία</th><th className="right">Ποσ.</th><th className="right">Τιμή</th><th>{kind === 'oe' ? 'Γενικό είδος' : 'Είδος TecDoc'}</th></tr>
      </thead>
      <tbody>
        {parts.map((p) => (
          <tr key={p.id}>
            <td className="mono">{p.number}</td>
            <td>{p.name}{p.add && <div className="muted small">{p.add}</div>}</td>
            <td className="right">{p.qty ?? ''}</td>
            <td className="right">{eur(p.price)}</td>
            <td className="small">
              {kind === 'oe'
                ? p.ga.map((g) => g.name).join(' · ')
                : p.td.map((t) => `${t.n} ${t.name}`).join(' · ')}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function CatalogBrowser({ vehicleId, hasVin, identified, onReady }) {
  const [kind, setKind] = useState(identified ? 'oe' : 'model');
  const [gfxGroup, setGfxGroup] = useState(null); // σχέδιο που ανοίγει από το δέντρο μοντέλου
  const kinds = identified ? KINDS : [...MODEL_KINDS, ...(hasVin ? KINDS.filter((k) => k.key !== 'graphics') : [])];
  const oe = useCatalog(vehicleId, 'oe', hasVin && kind === 'oe', identified);
  const td = useCatalog(vehicleId, 'tecdoc', hasVin && kind === 'tecdoc', identified);
  const cur = kind === 'oe' ? oe : td;
  const d = cur.data;

  const [q, setQ] = useState('');
  const [open, setOpen] = useState(new Set());
  const [sel, setSel] = useState(null); // id κόμβου
  const [onlyFull, setOnlyFull] = useState(true);
  useEffect(() => { setSel(null); setQ(''); }, [kind]);

  // ειδοποίηση μόνο όταν ένα δέντρο ΜΟΛΙΣ ολοκληρώθηκε (όχι όταν ήταν ήδη έτοιμο)
  const prevStatus = useRef({});
  useEffect(() => {
    for (const [k, c] of [['oe', oe.data], ['tecdoc', td.data]]) {
      const before = prevStatus.current[k];
      if (c?.status === 'ready' && before && before !== 'ready') onReady?.(k);
      if (c?.status) prevStatus.current[k] = c.status;
    }
  }, [oe.data, td.data, onReady]);

  const byId = useMemo(() => new Map((d?.parts || []).map((p) => [p.id, p])), [d?.parts]);
  const f = q.trim().toLowerCase();
  const partMatch = useCallback((p) => !f || p.number.toLowerCase().includes(f) || p.name.toLowerCase().includes(f) || (p.add || '').toLowerCase().includes(f), [f]);
  const nodeParts = useCallback((n) => {
    const ids = n.children ? [...new Set(n.children.flatMap((c) => c.parts))] : n.parts;
    return ids.map((id) => byId.get(id)).filter(Boolean);
  }, [byId]);
  const nodeHit = useCallback((n) => !f || n.name.toLowerCase().includes(f) || String(n.number || '').includes(f) || nodeParts(n).some(partMatch), [f, nodeParts, partMatch]);

  const findNode = (id) => {
    for (const n of d?.nodes || []) {
      if (n.id === id) return n;
      for (const c of n.children || []) if (c.id === id) return { ...c, parent: n };
    }
    return null;
  };
  const selected = sel ? findNode(sel) : null;
  const shownParts = useMemo(() => {
    let list = selected ? nodeParts(selected) : f ? (d?.parts || []) : [];
    if (f && !(selected && selected.name.toLowerCase().includes(f))) list = list.filter(partMatch);
    return [...list].sort((a, b) => a.number.localeCompare(b.number));
  }, [selected, nodeParts, f, d?.parts, partMatch]);

  const toggle = (id) => setOpen((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  if (!hasVin && (kind === 'oe' || kind === 'tecdoc')) {
    return (
      <div className="muted">
        Το όχημα καταχωρήθηκε από επιλογή μοντέλου, χωρίς VIN. Το γνήσιο δέντρο (OE) και το TecDoc με κωδικούς του συγκεκριμένου
        οχήματος χρειάζονται VIN: συμπλήρωσέ το στο πεδίο VIN πιο πάνω (η φόρτωση θα χρεώσει μία αναζήτηση VIN).
      </div>
    );
  }

  const pct = d?.progress?.total ? Math.round((100 * d.progress.done) / d.progress.total) : 0;
  const tdNodes = (d?.nodes || []).filter((n) => (!onlyFull || n.count > 0) && nodeHit(n));
  const oeNodes = (d?.nodes || []).filter(nodeHit);

  const tabsBar = (
    <div className="tabs" style={{ margin: 0 }}>
      {kinds.map((k) => {
        const c = k.key === 'oe' ? oe.data : k.key === 'tecdoc' ? td.data : null;
        return (
          <button key={k.key} className={kind === k.key ? 'on' : ''} onClick={() => setKind(k.key)}>
            {k.label}{c?.status === 'ready' && <span className="cnt">{c.parts.length}</span>}
          </button>
        );
      })}
    </div>
  );

  if (kind === 'graphics' || kind === 'model') {
    return (
      <div>
        <div className="row spread" style={{ marginBottom: 10 }}>{tabsBar}</div>
        {kind === 'graphics'
          ? <GraphicsBrowser vehicleId={vehicleId} initialGroup={gfxGroup} />
          : <ModelTree vehicleId={vehicleId} onOpenGraphic={(g) => { setGfxGroup(g); setKind('graphics'); }} />}
      </div>
    );
  }

  return (
    <div>
      <div className="row spread" style={{ marginBottom: 10 }}>
        {tabsBar}
        {d?.status === 'ready' && (
          <span className="muted small">
            Φορτώθηκε {new Date(d.fetchedAt).toLocaleString('el-GR')} ·{' '}
            <button className="link" onClick={() => cur.start(true, identified || confirm('Η ανανέωση μπορεί να χρεώσει μία αναζήτηση VIN. Συνέχεια;'))}>Ανανέωση από API</button>
          </span>
        )}
      </div>

      {cur.err && <div className="error">{cur.err}</div>}
      {d?.status === 'none' && !d.supported && <div className="muted">Ο τρέχων πάροχος καταλόγου δεν δίνει αυτό το δέντρο.</div>}
      {d?.status === 'none' && d.supported && !identified && (
        <div className="loadbox">
          <div>Το δέντρο δεν έχει φορτωθεί. Το όχημα δεν ταυτοποιήθηκε με VIN, άρα η φόρτωση <b>θα χρεώσει μία αναζήτηση VIN</b>.</div>
          <div><button className="btn" onClick={() => confirm('Η φόρτωση θα χρεώσει μία αναζήτηση VIN. Συνέχεια;') && cur.start(false, true)}>Φόρτωση (χρέωση 1 VIN)</button></div>
        </div>
      )}
      {d?.status === 'loading' && (
        <div className="loadbox">
          <div>Φόρτωση από τον πάροχο… {d.progress?.total ? `${d.progress.done}/${d.progress.total} κλήσεις` : ''}</div>
          <div className="bar"><div style={{ width: `${pct}%` }} /></div>
          <div className="muted small">{kind === 'oe' ? 'Οι μεγάλες κατηγορίες (Αμάξωμα, Λοιπά) αργούν έως 1 λεπτό.' : '93 ομάδες γενικών ειδών TecDoc, 6 ταυτόχρονα.'} Δεν χρεώνεται νέα αναζήτηση VIN.</div>
        </div>
      )}
      {d?.status === 'error' && (
        <div className="error">
          {d.error} <button className="btn" onClick={() => cur.start(true, identified || confirm('Η φόρτωση θα χρεώσει μία αναζήτηση VIN. Συνέχεια;'))}>Ξανά</button>
        </div>
      )}
      {!d && !cur.err && <div className="muted">Φόρτωση…</div>}

      {d?.status === 'ready' && (
        <>
          <div className="row" style={{ marginBottom: 10 }}>
            <input placeholder="Αναζήτηση: κατηγορία, ονομασία ή κωδικός OE…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 340 }} />
            {kind === 'tecdoc' && (
              <label className="inline"><input type="checkbox" checked={onlyFull} onChange={(e) => setOnlyFull(e.target.checked)} /> μόνο είδη με ανταλλακτικά</label>
            )}
            <span className="muted small">
              {kind === 'oe'
                ? `${d.nodes.length} κατηγορίες · ${d.nodes.reduce((s, n) => s + n.children.length, 0)} γενικά είδη · ${d.parts.length} κωδικοί`
                : `${d.nodes.filter((n) => n.count > 0).length} από ${d.nodes.length} είδη TecDoc με ανταλλακτικά · ${d.parts.length} κωδικοί`}
            </span>
          </div>

          <div className="cat-split">
            <div className="cat-tree">
              {kind === 'oe' && oeNodes.map((n) => {
                const isOpen = open.has(n.id) || !!f;
                const kids = n.children.filter(nodeHit);
                return (
                  <div key={n.id} className="tnode">
                    <div className={`thead ${sel === n.id ? 'sel' : ''}`}>
                      <button className="caret" onClick={() => toggle(n.id)} aria-label={isOpen ? 'Σύμπτυξη' : 'Ανάπτυξη'}>{isOpen ? '▾' : '▸'}</button>
                      <button className="tname" onClick={() => { setSel(n.id); if (!isOpen) toggle(n.id); }}>
                        {n.name} <span className="muted">({n.count})</span>
                      </button>
                    </div>
                    {isOpen && kids.map((c) => (
                      <button key={c.id} className={`tleaf ${sel === c.id ? 'sel' : ''}`} onClick={() => setSel(c.id)}>
                        {c.name} <span className="muted">({c.count})</span>
                      </button>
                    ))}
                  </div>
                );
              })}
              {kind === 'tecdoc' && tdNodes.map((n) => (
                <button key={n.id} className={`tleaf td ${sel === n.id ? 'sel' : ''} ${n.count ? '' : 'empty'}`} onClick={() => setSel(n.id)}>
                  <span className="mono">{n.number}</span> {n.name || <span className="muted">—</span>} <span className="muted">({n.count})</span>
                </button>
              ))}
              {(kind === 'oe' ? oeNodes : tdNodes).length === 0 && <div className="muted" style={{ padding: 10 }}>Δεν βρέθηκε τίποτα.</div>}
            </div>

            <div className="cat-detail">
              {selected ? (
                <div className="cat-detail-head">
                  {selected.parent && <span className="muted">{selected.parent.name} › </span>}
                  <b>{kind === 'tecdoc' ? `${selected.number} ${selected.name}` : selected.name}</b>
                  <span className="muted"> · {shownParts.length} κωδικοί</span>
                </div>
              ) : f ? (
                <div className="cat-detail-head"><b>Αποτελέσματα αναζήτησης</b><span className="muted"> · {shownParts.length} κωδικοί</span></div>
              ) : (
                <div className="muted" style={{ padding: 12 }}>Διάλεξε κατηγορία αριστερά για να δεις τους γνήσιους κωδικούς.</div>
              )}
              {(selected || f) && <PartsTable parts={shownParts} kind={kind} />}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
