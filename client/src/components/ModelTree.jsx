import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';

// Δέντρο ανταλλακτικών του μοντέλου (αρχείο μοντέλων ProDevelop, χωρίς κλήση API).
// Κάθε είδος που ανοίγει ο χρήστης καταγράφεται στο όχημα (searches) — τίποτα άλλο δεν αποθηκεύεται.
export default function ModelTree({ vehicleId, onOpenGraphic }) {
  const [tree, setTree] = useState(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(new Set());
  const [sel, setSel] = useState(null); // { node, child }
  const [gfx, setGfx] = useState(null); // Set ομάδων που έχουν σχέδιο
  const [history, setHistory] = useState([]);

  useEffect(() => {
    api(`/vehicles/${vehicleId}/model-tree`).then(setTree).catch((e) => setErr(e.message));
    api(`/vehicles/${vehicleId}/graphics`).then((d) => setGfx(new Set(d.groups.map((g) => g.id)))).catch(() => setGfx(new Set()));
    api(`/vehicles/${vehicleId}/searches`).then(setHistory).catch(() => {});
  }, [vehicleId]);

  const f = q.trim().toLowerCase();
  const childHit = (c) => !f || c.name.toLowerCase().includes(f) || (c.generic || '').toLowerCase().includes(f) || c.altNames.some((n) => n.toLowerCase().includes(f));
  const nodes = useMemo(() => {
    if (!tree) return [];
    return tree.nodes
      .map((n) => (!f || n.name.toLowerCase().includes(f) ? n : { ...n, children: n.children.filter(childHit) }))
      .filter((n) => !f || n.name.toLowerCase().includes(f) || n.children.length);
  }, [tree, f]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (node, child) => {
    setSel({ node, child });
    api(`/vehicles/${vehicleId}/searches`, {
      method: 'POST',
      body: { kind: 'article', ref: child.gaId, name: child.name, group: node.groupId, groupName: node.name },
    }).then((item) => setHistory((h) => [item, ...h.filter((x) => !(x.kind === item.kind && x.ref === item.ref && x.group === item.group))]))
      .catch(() => {});
  };
  const jump = (s) => {
    if (s.kind === 'graphic') return onOpenGraphic?.(s.group);
    const node = tree?.nodes.find((n) => n.groupId === s.group);
    const child = node?.children.find((c) => c.gaId === s.ref);
    if (node && child) { setOpen((o) => new Set(o).add(node.id)); pick(node, child); }
  };
  const toggle = (id) => setOpen((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  if (err) return <div className="error">{err}</div>;
  if (!tree) return <div className="muted">Φόρτωση δέντρου μοντέλου…</div>;
  if (!tree.nodes.length) return <div className="muted">Το αρχείο μοντέλων δεν έχει δέντρο για αυτό το μοντέλο ({tree.mainTypeId}).</div>;

  return (
    <div>
      <div className="row spread" style={{ marginBottom: 10 }}>
        <input placeholder="Αναζήτηση: ομάδα ή είδος (π.χ. Anlasser, Bremse)…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 340 }} />
        <span className="muted small">{tree.nodes.length} ομάδες · {tree.articles} είδη · από το αρχείο μοντέλων (χωρίς κλήση API)</span>
      </div>
      <div className="cat-split">
        <div className="cat-tree">
          {nodes.map((n) => {
            const isOpen = open.has(n.id) || Boolean(f);
            return (
              <div key={n.id} className="tnode">
                <div className="thead">
                  <button className="caret" onClick={() => toggle(n.id)} aria-label={isOpen ? 'Σύμπτυξη' : 'Ανάπτυξη'}>{isOpen ? '▾' : '▸'}</button>
                  <button className="tname" onClick={() => toggle(n.id)}>
                    {n.name} <span className="muted">({n.count})</span>
                    {gfx?.has(n.groupId) && <span className="gfx-tag" title="Υπάρχει σχέδιο">σχέδιο</span>}
                  </button>
                </div>
                {isOpen && n.children.map((c) => (
                  <button key={c.id} className={`tleaf ${sel?.child?.id === c.id ? 'sel' : ''}`} onClick={() => pick(n, c)}>{c.name}</button>
                ))}
              </div>
            );
          })}
          {!nodes.length && <div className="muted small" style={{ padding: 8 }}>Δεν βρέθηκε τίποτα.</div>}
        </div>

        <div className="cat-detail">
          {!sel && (
            <div className="muted" style={{ padding: 12 }}>
              Άνοιξε μια ομάδα και επίλεξε είδος. Ό,τι επιλέγεις καταγράφεται στο όχημα.
            </div>
          )}
          {sel && (
            <div style={{ padding: 12 }}>
              <div className="muted small">{sel.node.name}</div>
              <h3 style={{ margin: '4px 0 10px' }}>{sel.child.name}</h3>
              <div className="kv" style={{ minWidth: 0 }}>
                <div>Γενικό είδος</div><div>{sel.child.generic || '—'} <span className="muted mono small">{sel.child.gaId}</span></div>
                {sel.child.altNames.length > 0 && (<><div>Άλλες ονομασίες</div><div>{sel.child.altNames.join(' · ')}</div></>)}
                {sel.child.notes.length > 0 && (<><div>Σημειώσεις</div><div>{sel.child.notes.join(' · ')}</div></>)}
                <div>Κωδικός OE</div>
                <div className="muted">Δεν δίνεται χωρίς VIN: η CarKit24 επιστρέφει γνήσιους κωδικούς μόνο με VIN.</div>
              </div>
              {gfx?.has(sel.node.groupId) && (
                <div style={{ marginTop: 12 }}>
                  <button className="btn" onClick={() => onOpenGraphic?.(sel.node.groupId)}>Άνοιγμα σχεδίου «{sel.node.name}»</button>
                </div>
              )}
            </div>
          )}

          {history.length > 0 && (
            <div style={{ margin: 12, marginTop: 18 }}>
              <h3 style={{ margin: '0 0 6px', fontSize: 14 }}>Αναζητήσεις σε αυτό το όχημα ({history.length})</h3>
              <table className="cat-parts">
                <tbody>
                  {history.slice(0, 15).map((s, i) => (
                    <tr key={i} onClick={() => jump(s)} style={{ cursor: 'pointer' }}>
                      <td className="small">{s.kind === 'graphic' ? 'Σχέδιο' : 'Είδος'}</td>
                      <td>{s.name || s.ref}<div className="muted small">{s.groupName}</div></td>
                      <td className="small muted right">{new Date(s.at).toLocaleString('el-GR')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
