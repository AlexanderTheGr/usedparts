import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, vehicleLabel, VSTATUS } from '../api.js';

export default function Vehicles() {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  useEffect(() => {
    const t = setTimeout(() => api(`/vehicles?q=${encodeURIComponent(q)}`).then(setRows), 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <>
      <div className="row spread"><h1>Οχήματα</h1><Link className="btn primary" to="/vehicles/new">+ Νέο όχημα</Link></div>
      <div className="card">
        <input placeholder="Αναζήτηση VIN, μάρκα, μοντέλο, πινακίδα, κωδ. αποθήκης" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%' }} />
      </div>
      <table>
        <thead><tr><th>Όχημα</th><th>VIN</th><th>Κινητήρας</th><th>Χλμ</th><th>Κατάσταση</th><th>Ανταλλακτικά</th><th>Αξία</th><th>Καταχώρηση</th></tr></thead>
        <tbody>
          {rows.map((v) => (
            <tr key={v._id}>
              <td><Link to={`/vehicles/${v._id}`}>{vehicleLabel(v)}</Link></td>
              <td>{v.vin || <span className="muted">χειροκίνητα</span>}</td>
              <td>{v.engineCode} {v.kw ? `${v.kw}kW` : ''}</td>
              <td>{v.mileage?.toLocaleString('el-GR')}</td>
              <td><span className="tag">{VSTATUS[v.status]}</span></td>
              <td>{v.partsCount}</td>
              <td>{v.partsValue ? v.partsValue.toLocaleString('el-GR', { style: 'currency', currency: 'EUR' }) : ''}</td>
              <td className="muted">{new Date(v.createdAt).toLocaleDateString('el-GR')}</td>
            </tr>
          ))}
          {!rows.length && <tr><td colSpan="8" className="muted">Δεν υπάρχουν οχήματα.</td></tr>}
        </tbody>
      </table>
    </>
  );
}
