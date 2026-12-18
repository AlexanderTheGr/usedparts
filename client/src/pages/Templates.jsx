import { useEffect, useState } from 'react';
import { api } from '../api.js';

const VARS = ['category', 'categoryPath', 'group', 'make', 'model', 'variant', 'year', 'years', 'yearFrom', 'yearTo', 'engine', 'engineCode', 'fuel', 'kw', 'hp', 'ccm', 'oem', 'oemAll', 'vin', 'sku'];
const empty = { name: '', pattern: '', descriptionPattern: '', isDefault: false };

export default function Templates() {
  const [list, setList] = useState([]);
  const [f, setF] = useState(empty);
  const [preview, setPreview] = useState({});
  const load = () => api('/templates').then(setList);
  useEffect(() => { load(); }, []);
  useEffect(() => {
    const t = setTimeout(() => api('/templates/preview', { method: 'POST', body: f }).then(setPreview), 200);
    return () => clearTimeout(t);
  }, [f.pattern, f.descriptionPattern]);

  const save = async () => {
    const body = { name: f.name, pattern: f.pattern, descriptionPattern: f.descriptionPattern, isDefault: f.isDefault };
    if (f._id) await api(`/templates/${f._id}`, { method: 'PATCH', body }); else await api('/templates', { method: 'POST', body });
    setF(empty); load();
  };
  const del = async (t) => { if (confirm(`Διαγραφή "${t.name}";`)) { await api(`/templates/${t._id}`, { method: 'DELETE' }); load(); } };

  return (
    <>
      <h1>Πρότυπα τίτλων</h1>
      <table>
        <thead><tr><th>Όνομα</th><th>Τίτλος</th><th></th></tr></thead>
        <tbody>
          {list.map((t) => (
            <tr key={t._id}>
              <td>{t.name} {t.isDefault && <span className="tag active">προεπιλογή</span>}</td>
              <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{t.pattern}</td>
              <td className="row"><button className="link" onClick={() => setF({ ...empty, ...t })}>Επεξεργασία</button><button className="link" style={{ color: 'var(--danger)' }} onClick={() => del(t)}>Διαγραφή</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <br />
      <div className="card">
        <h2>{f._id ? 'Επεξεργασία προτύπου' : 'Νέο πρότυπο'}</h2>
        <div className="muted" style={{ marginBottom: 10 }}>Μεταβλητές: {VARS.map((v) => <code key={v} style={{ marginRight: 6 }}>{`{${v}}`}</code>)}</div>
        <label>Όνομα<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label><br />
        <label>Τίτλος<input value={f.pattern} onChange={(e) => setF({ ...f, pattern: e.target.value })} style={{ fontFamily: 'monospace' }} /></label>
        <div className="muted" style={{ margin: '4px 0 12px' }}>Προεπισκόπηση: <b>{preview.title}</b></div>
        <label>Περιγραφή<textarea value={f.descriptionPattern || ''} onChange={(e) => setF({ ...f, descriptionPattern: e.target.value })} style={{ fontFamily: 'monospace' }} /></label>
        <div className="muted" style={{ margin: '4px 0 12px' }}>{preview.description}</div>
        <label style={{ flexDirection: 'row', color: 'inherit' }}><input type="checkbox" checked={f.isDefault} onChange={(e) => setF({ ...f, isDefault: e.target.checked })} /> Προεπιλογή</label><br />
        <div className="row">
          <button className="btn primary" disabled={!f.name || !f.pattern} onClick={save}>Αποθήκευση</button>
          {f._id && <button className="btn" onClick={() => setF(empty)}>Ακύρωση</button>}
        </div>
      </div>
    </>
  );
}
