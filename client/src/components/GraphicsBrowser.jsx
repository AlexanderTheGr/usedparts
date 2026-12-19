import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';

const eur = (n) => (n == null ? '—' : `${n.toFixed(2)} €`);

// Αναζήτηση μέσω σχεδιαγράμματος (CarKit24, με VIN). Τίποτα δεν αποθηκεύεται στη βάση.
// Αριστερά οι ομάδες σχεδίων, στη μέση το SVG: κλικ σε εξάρτημα → οι κωδικοί OE του (DVN).
// groupsUrl / groupUrl: άλλη πηγή (π.χ. VIN2 χωρίς όχημα). onLoad: όλη η απάντηση των ομάδων.
export default function GraphicsBrowser({ vehicleId, initialGroup, groupsUrl, groupUrl, onLoad }) {
  const gUrl = groupsUrl || `/vehicles/${vehicleId}/graphics`;
  const oneUrl = (id) => (groupUrl ? groupUrl(id) : `/vehicles/${vehicleId}/graphics/${id}`);
  const [groups, setGroups] = useState(null);
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const [gid, setGid] = useState(initialGroup || null);
  const [g, setG] = useState(null); // { svg, parts, dvnCount, unresolved }
  const [gErr, setGErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [dvns, setDvns] = useState([]); // επιλεγμένοι DVN
  const [label, setLabel] = useState('');
  const svgBox = useRef();
  const gidRef = useRef(null);
  const groupName = useRef('');

  useEffect(() => {
    setGroups(null); setErr('');
    api(gUrl).then((d) => { setGroups(d.groups); onLoad?.(d); }).catch((e) => setErr(e.message));
  }, [gUrl]);

  useEffect(() => {
    if (!gid) return;
    let off = false;
    setG(null); setGErr(''); setDvns([]); setLabel(''); setBusy(true);
    api(oneUrl(gid))
      .then((d) => { if (!off) setG(d); })
      .catch((e) => { if (!off) setGErr(e.message); })
      .finally(() => { if (!off) setBusy(false); });
    return () => { off = true; };
  }, [gUrl, gid]);

  // κλικ σε hotspot του SVG (delegation)
  useEffect(() => {
    const box = svgBox.current;
    if (!box || !g) return;
    const onClick = (e) => {
      const a = e.target.closest('a[data-dvns]');
      if (!a) return;
      e.preventDefault();
      const list = a.getAttribute('data-dvns').split(',').filter(Boolean);
      const name = a.getAttribute('data-tooltip-content') || '';
      setDvns(list);
      setLabel(name);
      // καταγραφή του εξαρτήματος που άνοιξε ο χρήστης
      if (list.length && vehicleId) {
        api(`/vehicles/${vehicleId}/searches`, {
          method: 'POST',
          body: { kind: 'graphic', ref: list.join(','), name, group: gidRef.current, groupName: groupName.current },
        }).catch(() => {});
      }
    };
    box.addEventListener('click', onClick);
    return () => box.removeEventListener('click', onClick);
  }, [g]);

  // επισήμανση επιλεγμένου hotspot
  useEffect(() => {
    const box = svgBox.current;
    if (!box) return;
    box.querySelectorAll('a[data-dvns]').forEach((a) => {
      const on = dvns.length && a.getAttribute('data-dvns').split(',').some((x) => dvns.includes(x));
      a.classList.toggle('on', Boolean(on));
    });
  }, [dvns, g]);

  const withCodes = useMemo(() => new Set((g?.parts || []).map((p) => p.dvn)), [g]);
  // hotspots χωρίς κωδικό OE για αυτό το VIN → αχνά
  useEffect(() => {
    const box = svgBox.current;
    if (!box || !g) return;
    box.querySelectorAll('a[data-dvns]').forEach((a) => {
      if (g.codes) {
        const has = a.getAttribute('data-dvns').split(',').some((x) => withCodes.has(x));
        a.classList.toggle('nocode', !has);
      }
      if (!a.querySelector('title')) {
        const t = document.createElementNS('http://www.w3.org/2000/svg', 'title');
        t.textContent = a.getAttribute('data-tooltip-content') || '';
        a.prepend(t);
      }
    });
  }, [g, withCodes]);

  const shown = useMemo(() => {
    const list = g?.parts || [];
    return dvns.length ? list.filter((p) => dvns.includes(p.dvn)) : list;
  }, [g, dvns]);

  if (err) return <div className="error">{err}</div>;
  if (!groups) return <div className="muted">Φόρτωση ομάδων σχεδίων…</div>;

  const f = q.trim().toLowerCase();
  const list = groups.filter((x) => !f || x.name.toLowerCase().includes(f) || (x.nameOrig || '').toLowerCase().includes(f));
  const cur = groups.find((x) => x.id === gid);
  gidRef.current = gid;
  groupName.current = cur?.name || '';

  return (
    <div className="gfx-split">
      <div className="gfx-groups">
        <input placeholder={`Αναζήτηση σε ${groups.length} σχέδια…`} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="gfx-list">
          {list.map((x) => (
            <button key={x.id} className={x.id === gid ? 'on' : ''} onClick={() => setGid(x.id)} title={x.nameOrig ? `DE: ${x.nameOrig}` : undefined}>{x.name}{x.missing && <span className="tag de" style={{ marginLeft: 6 }}>DE</span>}</button>
          ))}
          {!list.length && <div className="muted small" style={{ padding: 8 }}>Κανένα σχέδιο.</div>}
        </div>
      </div>

      <div className="gfx-main">
        {!gid && <div className="muted" style={{ padding: 20 }}>Επίλεξε σχέδιο από τη λίστα. Μετά πάτα πάνω σε ένα εξάρτημα για να δεις τους γνήσιους κωδικούς του.</div>}
        {busy && <div className="muted" style={{ padding: 20 }}>Φόρτωση σχεδίου και κωδικών…</div>}
        {gErr && <div className="error">{gErr}</div>}
        {g && (
          <>
            <div className="row spread" style={{ marginBottom: 6 }}>
              <b>{cur?.name}</b>
              <span className="muted small">
                {g.codes
                  ? <>{g.parts.length} κωδικοί OE · {g.dvnCount} σημεία{g.unresolved ? ` · ${g.unresolved} χωρίς αντιστοίχιση` : ''}</>
                  : 'Χωρίς κωδικούς OE (χρειάζονται VIN)'}
              </span>
            </div>
            <div className="gfx-body">
              <div className="gfx-svg" ref={svgBox} dangerouslySetInnerHTML={{ __html: g.svg }} />
              {!g.codes && (
                <div className="gfx-parts">
                  <b>{label || 'Πάτα πάνω σε ένα εξάρτημα'}</b>
                  {dvns.length > 0 && <div className="muted small" style={{ margin: '4px 0 8px' }}>DVN {dvns.join(', ')} · καταγράφηκε στις αναζητήσεις του οχήματος</div>}
                  <div className="muted small" style={{ marginTop: 8 }}>
                    Το όχημα καταχωρήθηκε από επιλογή μοντέλου. Η CarKit24 δίνει τους γνήσιους κωδικούς και τις τιμές ανά σημείο του σχεδίου μόνο με VIN.
                  </div>
                </div>
              )}
              {g.codes && <div className="gfx-parts">
                <div className="row spread" style={{ marginBottom: 6 }}>
                  <b>{dvns.length ? (label || 'Επιλεγμένο εξάρτημα') : 'Όλοι οι κωδικοί του σχεδίου'}</b>
                  {dvns.length > 0 && <button className="link" onClick={() => { setDvns([]); setLabel(''); }}>όλοι</button>}
                </div>
                {dvns.length > 0 && <div className="muted small" style={{ marginBottom: 6 }}>DVN {dvns.join(', ')}</div>}
                {shown.length ? (
                  <table className="cat-parts">
                    <thead><tr><th>Κωδικός OE</th><th>Ονομασία</th><th className="right">Τιμή</th></tr></thead>
                    <tbody>
                      {shown.map((p, i) => (
                        <tr key={p.dvn + p.number + i} className={dvns.includes(p.dvn) ? '' : undefined}
                          onClick={() => { setDvns([p.dvn]); setLabel(p.name); }} style={{ cursor: 'pointer' }}>
                          <td className="mono">{p.number}<div className="muted small">DVN {p.dvn}</div></td>
                          <td>{p.name}{p.genericName && p.genericName !== p.name && <div className="muted small">{p.genericName}</div>}</td>
                          <td className="right">{eur(p.price)}{p.priceDate && <div className="muted small">{p.priceDate}</div>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div className="muted small">Δεν υπάρχει γνήσιος κωδικός για αυτό το σημείο στο συγκεκριμένο VIN.</div>
                )}
              </div>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
