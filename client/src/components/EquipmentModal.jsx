import { useMemo, useState } from 'react';
import Modal from './Modal.jsx';

const TYPE = { VARIANT: 'Έκδοση', STANDARD: 'Βασικός', SPECIAL: 'Πρόσθετος' };

export default function EquipmentModal({ vehicle, onClose }) {
  const [q, setQ] = useState('');
  const f = q.trim().toLowerCase();
  const groups = useMemo(() => {
    const m = new Map();
    for (const e of vehicle.equipment || []) {
      if (f && !`${e.name} ${e.category} ${e.nameOrig || ''} ${e.categoryOrig || ''}`.toLowerCase().includes(f)) continue;
      if (!m.has(e.category)) m.set(e.category, []);
      m.get(e.category).push(e);
    }
    return [...m.entries()];
  }, [vehicle.equipment, f]);
  const manuf = (vehicle.manufacturerEquipment || []).filter((x) => !f || x.toLowerCase().includes(f));

  return (
    <Modal title={`Εξοπλισμός — ${vehicle.displayName || [vehicle.make, vehicle.model, vehicle.variant].filter(Boolean).join(' ')}`} onClose={onClose} wide>
      <div className="row" style={{ marginBottom: 12 }}>
        <input autoFocus placeholder="Αναζήτηση εξοπλισμού…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 280 }} />
        <span className="muted">{(vehicle.equipment || []).length} στοιχεία · {(vehicle.manufacturerEquipment || []).length} κωδικοί κατασκευαστή</span>
      </div>

      {vehicle.colors?.length > 0 && !f && (
        <div className="eq-colors">
          {vehicle.colors.map((c, i) => (
            <div key={i}><span className="muted" title={c.nameOrig ? `DE: ${c.nameOrig}` : undefined}>{c.name}:</span> {c.value} {c.code && <span className="tag">{c.code}</span>}</div>
          ))}
        </div>
      )}

      <div className="eq-grid">
        {groups.map(([cat, items]) => (
          <div key={cat} className="eq-group">
            <h3 title={items[0]?.categoryOrig ? `DE: ${items[0].categoryOrig}` : undefined}>{cat} <span className="muted">({items.length})</span></h3>
            <ul>
              {items.map((e, i) => (
                <li key={i} title={e.nameOrig ? `DE: ${e.nameOrig}` : undefined}>{e.name} {e.missing && <span className="tag de">DE</span>} {e.type !== 'STANDARD' && <span className={`tag eq-${e.type}`}>{TYPE[e.type] || e.type}</span>}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {manuf.length > 0 && (
        <>
          <h3 style={{ marginTop: 16 }}>Εξοπλισμός κατά τον κατασκευαστή <span className="muted">({manuf.length})</span></h3>
          <div className="eq-manuf">{manuf.map((x, i) => <span key={i} className="tag">{x}</span>)}</div>
        </>
      )}
      {!groups.length && !manuf.length && <div className="muted">Δεν βρέθηκε εξοπλισμός.</div>}
      <p className="muted" style={{ marginTop: 14, fontSize: 12 }}>Στα ελληνικά εμφανίζονται όσες μεταφράσεις έχουν εγκριθεί (Μεταφράσεις → Εξοπλισμός)· οι υπόλοιπες μένουν στα γερμανικά με σήμα DE.</p>
    </Modal>
  );
}
