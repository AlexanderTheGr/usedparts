import { useMemo, useState } from 'react';

// Επιστρέφει όλα τα φύλλα με το path τους
export function flattenLeaves(nodes, path = []) {
  const out = [];
  for (const n of nodes || []) {
    if (n.children?.length) out.push(...flattenLeaves(n.children, [...path, n.name]));
    else out.push({ id: n.id, name: n.name, path, nameOrig: n.nameOrig, missing: n.missing });
  }
  return out;
}

function Group({ node, selected, toggle, existing, filter, depth = 0 }) {
  const leaves = useMemo(() => flattenLeaves([node]), [node]);
  const visible = leaves.filter((l) => !filter || l.name.toLowerCase().includes(filter) || (l.nameOrig || '').toLowerCase().includes(filter) || l.path.join(' ').toLowerCase().includes(filter));
  if (!visible.length) return null;
  const selectable = visible.filter((l) => !existing.has(l.id));
  const all = selectable.length > 0 && selectable.every((l) => selected.has(l.id));
  const some = selectable.some((l) => selected.has(l.id));
  const head = (
    <div className="head">
      <input type="checkbox" checked={all} ref={(el) => el && (el.indeterminate = some && !all)} onChange={() => toggle(selectable, !all)} />
      {node.name} <span className="muted">({visible.length})</span>
    </div>
  );
  const body = node.children.map((c) =>
    c.children?.length ? (
      <div key={c.id} style={{ marginLeft: 14 }}>
        <Group node={c} selected={selected} toggle={toggle} existing={existing} filter={filter} depth={depth + 1} />
      </div>
    ) : (
      visible.some((l) => l.id === c.id) && (
        <label key={c.id} className={`item ${existing.has(c.id) ? 'done' : ''}`} title={c.nameOrig ? `DE: ${c.nameOrig}` : c.missing ? 'Η ελληνική μετάφραση δεν έχει εγκριθεί ακόμα' : undefined}>
          <input type="checkbox" disabled={existing.has(c.id)} checked={selected.has(c.id)} onChange={() => toggle([leaves.find((l) => l.id === c.id)], !selected.has(c.id))} />
          {c.name} {c.missing && <span className="tag de">DE</span>} {existing.has(c.id) && <span className="tag">υπάρχει</span>}
        </label>
      )
    )
  );
  return depth === 0 ? <div className="catgroup">{head}{body}</div> : <>{head}{body}</>;
}

export default function CategoryTree({ categories, existing, selected, onChange }) {
  const [filter, setFilter] = useState('');
  const ex = useMemo(() => new Set(existing), [existing]);
  const toggle = (leaves, on) => {
    const next = new Map(selected);
    for (const l of leaves) on ? next.set(l.id, l) : next.delete(l.id);
    onChange(next);
  };
  const allLeaves = useMemo(() => flattenLeaves(categories), [categories]);
  const f = filter.trim().toLowerCase();
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <input placeholder="Φίλτρο κατηγοριών…" value={filter} onChange={(e) => setFilter(e.target.value)} style={{ width: 260 }} />
        <button className="btn" onClick={() => toggle(allLeaves.filter((l) => !ex.has(l.id)), true)}>Επιλογή όλων</button>
        <button className="btn" onClick={() => onChange(new Map())}>Καθαρισμός</button>
        <span className="muted">{selected.size} επιλεγμένες · {ex.size} ήδη καταχωρημένες · {allLeaves.length} σύνολο</span>
      </div>
      <div className="cats">
        {categories.map((n) =>
          n.children?.length ? (
            <Group key={n.id} node={n} selected={selected} toggle={toggle} existing={ex} filter={f} />
          ) : (
            <label key={n.id} className="item"><input type="checkbox" checked={selected.has(n.id)} disabled={ex.has(n.id)} onChange={() => toggle([{ id: n.id, name: n.name, path: [] }], !selected.has(n.id))} />{n.name}</label>
          )
        )}
      </div>
    </>
  );
}
