import { useEffect, useState } from 'react';
import { api } from '../api.js';

// Ιστορικό αναζητήσεων ανά είδος (plate | vin | vin2 | vin3 | manual), τελευταίες 50 στον server.
// saveSearch() καταγράφει και ειδοποιεί όλα τα ανοιχτά ιστορικά να ανανεωθούν.
export function saveSearch(kind, query, label = '') {
  if (!query) return;
  api('/search-history', { method: 'POST', body: { kind, query, label } })
    .then(() => window.dispatchEvent(new CustomEvent('search-history', { detail: kind })))
    .catch(() => {});
}

const when = (d) => {
  const t = new Date(d);
  const today = new Date().toDateString() === t.toDateString();
  return today ? t.toLocaleTimeString('el-GR', { hour: '2-digit', minute: '2-digit' }) : t.toLocaleDateString('el-GR', { day: '2-digit', month: '2-digit' });
};

const SHOW = 6;

export default function SearchHistory({ kind, onPick, labelOnly = false }) {
  const [items, setItems] = useState([]);
  const [all, setAll] = useState(false);

  useEffect(() => {
    const load = () => api(`/search-history?kind=${kind}`).then(setItems).catch(() => {});
    load();
    const on = (e) => { if (e.detail === kind) load(); };
    window.addEventListener('search-history', on);
    return () => window.removeEventListener('search-history', on);
  }, [kind]);

  const remove = async (e, id) => {
    e.stopPropagation();
    setItems((x) => x.filter((i) => i._id !== id));
    api(`/search-history/${id}`, { method: 'DELETE' }).catch(() => {});
  };

  if (!items.length) return null;
  const list = all ? items : items.slice(0, SHOW);
  return (
    <div className="history">
      <span className="muted small">Πρόσφατες:</span>
      {list.map((h) => (
        <button key={h._id} className="hist-chip" onClick={() => onPick(h)} title={`${h.label || ''}\n${when(h.updatedAt)}`}>
          {labelOnly ? <b>{h.label || h.query}</b> : <><b className="mono">{h.query}</b>{h.label && <span className="muted"> · {h.label}</span>}</>}
          <span className="hist-x" onClick={(e) => remove(e, h._id)} title="Αφαίρεση από το ιστορικό">×</span>
        </button>
      ))}
      {items.length > SHOW && (
        <button className="link small" onClick={() => setAll(!all)}>{all ? 'Λιγότερα' : `Όλο το ιστορικό (${items.length})`}</button>
      )}
    </div>
  );
}
