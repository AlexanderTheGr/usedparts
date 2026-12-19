import { useEffect, useState } from 'react';
import { api } from '../api.js';

const eur = (n) => (n == null ? '—' : n.toLocaleString('el-GR', { style: 'currency', currency: 'EUR' }));

// Τιμές αναφοράς στη σελίδα ανταλλακτικού: γνήσιο (κατάλογος API) και aftermarket (τιμοκατάλογος).
// onUse(τιμή) βάζει την τιμή στο πεδίο Τιμή ή Κόστος· ο χρήστης κρίνει.
export default function PriceRef({ partId, codesKey, onUse }) {
  const [d, setD] = useState(null);
  useEffect(() => { api(`/parts/${partId}/prices`).then(setD).catch(() => setD(null)); }, [partId, codesKey]);
  if (!d) return null;
  const { oe, am } = d.best;
  const many = d.rows.length > 1;
  return (
    <div className="price-ref">
      <div className="pr-head">Τιμές αναφοράς</div>
      <div className="pr-boxes">
        <div className="pr-box oe">
          <span className="muted small">Τιμή γνησίου</span>
          <b>{eur(oe?.price)}</b>
          <span className="muted small">{oe ? `κωδ. ${oe.code} · από τον κατάλογο` : 'δεν υπάρχει στον κατάλογο'}</span>
          {oe && onUse && <span className="pr-use"><button className="link" onClick={() => onUse('price', oe.price)}>→ Τιμή</button> <button className="link" onClick={() => onUse('cost', oe.price)}>→ Κόστος</button></span>}
        </div>
        <div className="pr-box am">
          <span className="muted small">Τιμή aftermarket (λιανική χωρίς ΦΠΑ)</span>
          <b>{eur(am?.price)}</b>
          <span className="muted small">{am ? `${am.amCode || 'χωρίς κωδικό'} · για ${am.oem}` : 'δεν υπάρχει στον τιμοκατάλογο'}</span>
          {am && onUse && <span className="pr-use"><button className="link" onClick={() => onUse('price', am.price)}>→ Τιμή</button> <button className="link" onClick={() => onUse('cost', am.price)}>→ Κόστος</button></span>}
        </div>
      </div>
      {many && (
        <details className="small" style={{ marginTop: 6 }}>
          <summary>Ανά γνήσιο κωδικό ({d.rows.length})</summary>
          <table className="pr-table">
            <thead><tr><th>Γνήσιος</th><th className="right">Γνήσιο</th><th>Aftermarket</th></tr></thead>
            <tbody>
              {d.rows.map((r) => (
                <tr key={r.code}>
                  <td style={{ fontFamily: 'monospace' }}>{r.code}</td>
                  <td className="right">{eur(r.oe)}</td>
                  <td>{r.am.length ? r.am.map((x) => `${x.amCode || '—'}: ${eur(x.price)}`).join(' · ') : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </div>
  );
}
