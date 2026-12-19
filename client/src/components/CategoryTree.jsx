import { useEffect, useMemo, useState } from 'react';
import { api } from '../api.js';

// Κλειδί ρύθμισης = αρχικό όνομα από τον πάροχο (ίδιο σε όλα τα οχήματα)
const keyOf = (n) => n.nameOrig || n.name;

// Κουμπί «με / χωρίς κινητήρα» στον τίτλο-περιγραφή. own = ρύθμιση του ίδιου κόμβου (ή undefined = κληρονομεί)
function EngineChip({ node, inherited, rules, setRule }) {
  const own = rules[keyOf(node)];
  const on = own ?? inherited;
  const click = (e) => {
    e.preventDefault(); e.stopPropagation();
    const next = !on;
    setRule(keyOf(node), next === inherited ? null : next); // ίδιο με την ομάδα → χωρίς δική του ρύθμιση
  };
  return (
    <button type="button" className={`eng-chip ${on ? 'on' : 'off'}${own !== undefined ? ' own' : ''}`} onClick={click}
      title={(on ? 'Ο τίτλος/η περιγραφή γράφει κινητήρα (κυβικά, καύσιμο). ' : 'Χωρίς κινητήρα: μόνο όχημα και χρονολογία. ') + (own !== undefined ? 'Δική της ρύθμιση.' : 'Από την ομάδα.') + ' Κλικ για αλλαγή.'}>
      {on ? 'κινητήρας' : 'χωρίς κινητήρα'}
    </button>
  );
}

// Ταξινόμηση α→ω (ελληνικά)· όσα δεν έχουν εγκεκριμένη μετάφραση (γερμανικά) πάνε στο τέλος. Σε όλα τα επίπεδα.
const coll = new Intl.Collator('el', { sensitivity: 'base', numeric: true });
export function sortTree(nodes) {
  return [...(nodes || [])]
    .map((n) => (n.children?.length ? { ...n, children: sortTree(n.children) } : n))
    .sort((a, b) => (!!a.missing - !!b.missing) || coll.compare(a.name || '', b.name || ''));
}

// Επιστρέφει όλα τα φύλλα με το path τους
export function flattenLeaves(nodes, path = []) {
  const out = [];
  for (const n of nodes || []) {
    if (n.children?.length) out.push(...flattenLeaves(n.children, [...path, n.name]));
    else out.push({ id: n.id, name: n.name, path, nameOrig: n.nameOrig, missing: n.missing });
  }
  return out;
}

// collapsible: προβολή λίστας (φυσαρμόνικα)· open/onToggle για το αν είναι ανοιχτή η ομάδα
function Group({ node, selected, toggle, existing, filter, depth = 0, inherited = true, rules, setRule, collapsible = false, open = true, onToggle }) {
  const here = rules[keyOf(node)] ?? inherited;
  const leaves = useMemo(() => flattenLeaves([node]), [node]);
  const visible = leaves.filter((l) => !filter || l.name.toLowerCase().includes(filter) || (l.nameOrig || '').toLowerCase().includes(filter) || l.path.join(' ').toLowerCase().includes(filter));
  if (!visible.length) return null;
  const selectable = visible.filter((l) => !existing.has(l.id));
  const all = selectable.length > 0 && selectable.every((l) => selected.has(l.id));
  const some = selectable.some((l) => selected.has(l.id));
  const shown = !collapsible || open || !!filter; // με φίλτρο ανοίγουν όσες ταιριάζουν
  const head = (
    <div className="head" style={collapsible ? { cursor: 'pointer' } : undefined} onClick={collapsible ? (e) => { if (!['INPUT', 'BUTTON'].includes(e.target.tagName)) onToggle(); } : undefined}>
      {collapsible && <button type="button" className={`caret${shown ? ' open' : ''}`} onClick={(e) => { e.stopPropagation(); onToggle(); }} aria-expanded={shown} title={shown ? 'Κλείσιμο' : 'Άνοιγμα'}>▸</button>}
      <input type="checkbox" checked={all} ref={(el) => el && (el.indeterminate = some && !all)} onChange={() => toggle(selectable, !all)} />
      {node.name} <span className="muted">({visible.length})</span>
      <EngineChip node={node} inherited={inherited} rules={rules} setRule={setRule} />
    </div>
  );
  const body = node.children.map((c) =>
    c.children?.length ? (
      <div key={c.id} style={{ marginLeft: 14 }}>
        <Group node={c} selected={selected} toggle={toggle} existing={existing} filter={filter} depth={depth + 1} inherited={here} rules={rules} setRule={setRule} />
      </div>
    ) : (
      visible.some((l) => l.id === c.id) && (
        <label key={c.id} className={`item ${existing.has(c.id) ? 'done' : ''}`} title={c.nameOrig ? `DE: ${c.nameOrig}` : c.missing ? 'Η ελληνική μετάφραση δεν έχει εγκριθεί ακόμα' : undefined}>
          <input type="checkbox" disabled={existing.has(c.id)} checked={selected.has(c.id)} onChange={() => toggle([leaves.find((l) => l.id === c.id)], !selected.has(c.id))} />
          {c.name} {c.missing && <span className="tag de">DE</span>} {existing.has(c.id) && <span className="tag">υπάρχει</span>}
          <EngineChip node={c} inherited={here} rules={rules} setRule={setRule} />
        </label>
      )
    )
  );
  return depth === 0
    ? <div className={`catgroup${collapsible ? ' acc' : ''}${shown ? '' : ' closed'}`}>{head}{shown && body}</div>
    : <>{head}{body}</>;
}

export default function CategoryTree({ categories, existing, selected, onChange }) {
  const [filter, setFilter] = useState('');
  const [view, setView] = useState(() => localStorage.getItem('catView') || 'grid');
  const changeView = (v) => { setView(v); localStorage.setItem('catView', v); };
  const [openIds, setOpenIds] = useState(() => new Set()); // λίστα: όλες κλειστές αρχικά
  const toggleOpen = (id) => setOpenIds((o) => { const n = new Set(o); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const sorted = useMemo(() => sortTree(categories), [categories]);
  const [rules, setRules] = useState({});
  useEffect(() => { api('/category-rules').then(setRules).catch(() => {}); }, []);
  const setRule = async (key, engine) => {
    setRules((r) => { const n = { ...r }; if (engine === null) delete n[key]; else n[key] = engine; return n; });
    try { await api('/category-rules', { method: 'PUT', body: { key, engine } }); } catch (e) { alert(e.message); }
  };
  const ex = useMemo(() => new Set(existing), [existing]);
  const toggle = (leaves, on) => {
    const next = new Map(selected);
    for (const l of leaves) on ? next.set(l.id, l) : next.delete(l.id);
    onChange(next);
  };
  const allLeaves = useMemo(() => flattenLeaves(sorted), [sorted]);
  const f = filter.trim().toLowerCase();
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <input placeholder="Φίλτρο κατηγοριών…" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ width: 260 }} />
        <button className="btn" onClick={() => toggle(allLeaves.filter((l) => !ex.has(l.id)), true)}>Επιλογή όλων</button>
        <button className="btn" onClick={() => onChange(new Map())}>Καθαρισμός</button>
        <span className="seg">
          <button type="button" className={view === 'grid' ? 'on' : ''} onClick={() => changeView('grid')} title="Σε στήλες">▦ Πλέγμα</button>
          <button type="button" className={view === 'list' ? 'on' : ''} onClick={() => changeView('list')} title="Η μία κάτω από την άλλη">☰ Λίστα</button>
        </span>
        {view === 'list' && <>
          <button type="button" className="btn" onClick={() => setOpenIds(new Set(sorted.filter((n) => n.children?.length).map((n) => n.id)))}>Όλα ανοιχτά</button>
          <button type="button" className="btn" onClick={() => setOpenIds(new Set())}>Όλα κλειστά</button>
        </>}
        <span className="muted">{selected.size} επιλεγμένες · {ex.size} ήδη καταχωρημένες · {allLeaves.length} σύνολο</span>
      </div>
      <p className="muted small" style={{ margin: '0 0 10px' }}>Στον τίτλο και την περιγραφή: <span className="eng-chip on">κινητήρας</span> = όχημα, χρονολογία και κινητήρας (κυβικά, καύσιμο) · <span className="eng-chip off">χωρίς κινητήρα</span> = μόνο όχημα και χρονολογία, π.χ. «Volkswagen Golf (2008-2012)». Κλικ στην ομάδα αλλάζει όλες τις κατηγορίες της· κλικ σε κατηγορία μόνο αυτήν. Η ρύθμιση ισχύει για όλα τα οχήματα.</p>
      <div className={`cats${view === 'list' ? ' list' : ''}`}>
        {sorted.map((n) =>
          n.children?.length ? (
            <Group key={n.id} node={n} selected={selected} toggle={toggle} existing={ex} filter={f} rules={rules} setRule={setRule}
              collapsible={view === 'list'} open={openIds.has(n.id)} onToggle={() => toggleOpen(n.id)} />
          ) : (
            <label key={n.id} className="item"><input type="checkbox" checked={selected.has(n.id)} disabled={ex.has(n.id)} onChange={() => toggle([{ id: n.id, name: n.name, path: [] }], !selected.has(n.id))} />{n.name}</label>
          )
        )}
      </div>
    </>
  );
}
