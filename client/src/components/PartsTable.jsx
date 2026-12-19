import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, photoUrl, STATUS, vehicleLabel } from '../api.js';

export default function PartsTable({ items, reload, showVehicle = true }) {
  const [sel, setSel] = useState(new Set());
  const [bulkPrice, setBulkPrice] = useState('');
  const toggle = (id) => { const s = new Set(sel); s.has(id) ? s.delete(id) : s.add(id); setSel(s); };
  const allOn = items.length > 0 && items.every((p) => sel.has(p._id));

  const bulk = async (set) => { await api('/parts/bulk', { method: 'PATCH', body: { ids: [...sel], set } }); reload(); };
  const del = async () => {
    if (!confirm(`Διαγραφή ${sel.size} ανταλλακτικών;`)) return;
    await api('/parts/bulk-delete', { method: 'POST', body: { ids: [...sel] } }); setSel(new Set()); reload();
  };
  const savePrice = async (p, v) => {
    const price = v === '' ? null : Number(v);
    if (price === (p.price ?? null)) return;
    await api(`/parts/${p._id}`, { method: 'PATCH', body: { price } }); reload();
  };

  return (
    <>
      {sel.size > 0 && (
        <div className="card row">
          <b>{sel.size} επιλεγμένα:</b>
          <select defaultValue="" onChange={(e) => e.target.value && bulk({ status: e.target.value }).then(() => (e.target.value = ''))}>
            <option value="">Κατάσταση…</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <input className="price-in" type="number" placeholder="Τιμή €" value={bulkPrice} onChange={(e) => setBulkPrice(e.target.value)} />
          <button className="btn" disabled={bulkPrice === ''} onClick={() => bulk({ price: Number(bulkPrice) }).then(() => setBulkPrice(''))}>Ορισμός τιμής</button>
          <button className="btn" onClick={() => bulk({ 'channels': { cargr: true, web: true } })}>Δημοσίευση Car.gr + web</button>
          <button className="btn" onClick={() => bulk({ 'channels': { cargr: false, web: false } })}>Απόσυρση</button>
          <button className="btn danger" onClick={del}>Διαγραφή</button>
        </div>
      )}
      <table>
        <thead>
          <tr>
            <th><input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(items.map((p) => p._id)))} /></th>
            <th></th><th>SKU</th><th>Τίτλος</th>{showVehicle && <th>Όχημα</th>}<th>OEM</th><th>Τιμή €</th><th>Κατάσταση</th><th>Κανάλια</th>
          </tr>
        </thead>
        <tbody>
          {items.map((p) => (
            <tr key={p._id}>
              <td><input type="checkbox" checked={sel.has(p._id)} onChange={() => toggle(p._id)} /></td>
              <td>{p.photos?.[0] ? <img className="thumb" src={photoUrl(p.photos[0])} /> : <div className="thumb" />}</td>
              <td><Link to={`/parts/${p._id}`}>{p.sku}</Link></td>
              <td><Link to={`/parts/${p._id}`}>{p.title}</Link><div className="muted" style={{ fontSize: 12 }}>{[...(p.categoryPath || []), p.categoryName].join(' › ')}{p.location ? ` · θέση ${p.location}` : ''}</div></td>
              {showVehicle && <td>{p.vehicle && <Link to={`/vehicles/${p.vehicle._id}`}>{vehicleLabel(p.vehicle)}</Link>}</td>}
              <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{p.oemCodes?.join(', ')}</td>
              <td><input className="price-in" type="number" step="0.01" defaultValue={p.price ?? ''} key={p.price} onBlur={(e) => savePrice(p, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && e.target.blur()} />
                {(p.ref?.oe || p.ref?.am) && (
                  <div className="ref-prices" title="Τιμές αναφοράς: γνήσιο (κατάλογος) · aftermarket (τιμοκατάλογος, χωρίς ΦΠΑ)">
                    {p.ref.oe && <span className="oe">Γν. {p.ref.oe.price.toFixed(2)}</span>}
                    {p.ref.am && <span className="am">AM {p.ref.am.price.toFixed(2)}</span>}
                  </div>
                )}
              </td>
              <td>
                <select className={`tag status-select ${p.status}`} value={p.status} onChange={async (e) => { await api(`/parts/${p._id}`, { method: 'PATCH', body: { status: e.target.value } }); reload(); }}>
                  {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </td>
              <td className="muted">{[p.channels?.cargr && 'Car.gr', p.channels?.web && 'Web'].filter(Boolean).join(', ')}</td>
            </tr>
          ))}
          {!items.length && <tr><td colSpan="9" className="muted">Δεν υπάρχουν ανταλλακτικά.</td></tr>}
        </tbody>
      </table>
      {items.length > 0 && <p className="muted right">Αξία λίστας: {items.reduce((s, p) => s + (p.price || 0), 0).toLocaleString('el-GR', { style: 'currency', currency: 'EUR' })}</p>}
    </>
  );
}
