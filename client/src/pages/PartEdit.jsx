import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, CONDITION, photoUrl, STATUS, vehicleLabel } from '../api.js';

export default function PartEdit() {
  const { id } = useParams();
  const nav = useNavigate();
  const [p, setP] = useState(null);
  const [f, setF] = useState(null);
  const [msg, setMsg] = useState('');
  const [over, setOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef();

  const load = async () => {
    const d = await api(`/parts/${id}`);
    setP(d);
    setF({ title: d.title || '', description: d.description || '', oemCodes: (d.oemCodes || []).join(', '), condition: d.condition, price: d.price ?? '', quantity: d.quantity ?? 1, location: d.location || '', status: d.status, channels: d.channels || {} });
  };
  useEffect(() => { load(); }, [id]);

  const save = async () => {
    await api(`/parts/${id}`, {
      method: 'PATCH',
      body: { ...f, price: f.price === '' ? null : Number(f.price), quantity: Number(f.quantity) || 1, oemCodes: f.oemCodes.split(/[,\s]+/).filter(Boolean) },
    });
    setMsg('Αποθηκεύτηκε'); setTimeout(() => setMsg(''), 2000);
    load();
  };

  const upload = async (files) => {
    const imgs = [...files].filter((x) => x.type.startsWith('image/'));
    if (!imgs.length) return;
    const form = new FormData();
    imgs.forEach((x) => form.append('photos', x));
    setUploading(true);
    try { const photos = await api(`/parts/${id}/photos`, { method: 'POST', form }); setP({ ...p, photos }); } finally { setUploading(false); }
  };
  const delPhoto = async (ph) => setP({ ...p, photos: await api(`/parts/${id}/photos/${ph._id}`, { method: 'DELETE' }) });
  const move = async (i, d) => {
    const arr = [...p.photos];
    const j = i + d;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    setP({ ...p, photos: await api(`/parts/${id}/photos/order`, { method: 'PUT', body: { order: arr.map((x) => x._id) } }) });
  };
  const retitle = async () => { await api(`/parts/${id}/retitle`, { method: 'POST', body: {} }); load(); };
  const remove = async () => { if (confirm('Διαγραφή ανταλλακτικού;')) { await api(`/parts/${id}`, { method: 'DELETE' }); nav(-1); } };

  if (!p || !f) return <div className="muted">Φόρτωση…</div>;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <>
      <div className="row spread">
        <h1>{p.sku} · {p.categoryName}</h1>
        <div className="row"><button className="btn danger" onClick={remove}>Διαγραφή</button></div>
      </div>
      <div className="muted" style={{ marginTop: -10, marginBottom: 14 }}>
        Από όχημα: <Link to={`/vehicles/${p.vehicle._id}`}>{vehicleLabel(p.vehicle)}</Link> {p.vehicle.vin && <>· VIN <span style={{ fontFamily: 'monospace' }}>{p.vehicle.vin}</span></>}
      </div>

      <div className="card">
        <label>Τίτλος <span><button className="link" onClick={retitle}>↻ από προεπιλεγμένο πρότυπο</button></span><input value={f.title} onChange={set('title')} /></label>
        <br />
        <label>Περιγραφή<textarea value={f.description} onChange={set('description')} /></label>
        <br />
        <div className="grid">
          <label>Γνήσιοι κωδικοί (OEM)<input value={f.oemCodes} onChange={set('oemCodes')} style={{ fontFamily: 'monospace' }} /></label>
          <label>Τιμή €<input type="number" step="0.01" value={f.price} onChange={set('price')} /></label>
          <label>Ποσότητα<input type="number" value={f.quantity} onChange={set('quantity')} /></label>
          <label>Κατάσταση είδους<select value={f.condition} onChange={set('condition')}>{Object.entries(CONDITION).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          <label>Θέση αποθήκης<input value={f.location} onChange={set('location')} /></label>
          <label>Κατάσταση καταχώρησης<select value={f.status} onChange={set('status')}>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <label style={{ flexDirection: 'row', color: 'inherit' }}><input type="checkbox" checked={!!f.channels.cargr} onChange={(e) => setF({ ...f, channels: { ...f.channels, cargr: e.target.checked } })} /> Car.gr</label>
          <label style={{ flexDirection: 'row', color: 'inherit' }}><input type="checkbox" checked={!!f.channels.web} onChange={(e) => setF({ ...f, channels: { ...f.channels, web: e.target.checked } })} /> Web</label>
        </div>
        <br />
        <div className="row"><button className="btn primary" onClick={save}>Αποθήκευση</button><span className="muted">{msg}</span></div>
      </div>

      <div className="card">
        <h2>Φωτογραφίες ({p.photos.length})</h2>
        <div className="photos" style={{ marginBottom: 12 }}>
          {p.photos.map((ph, i) => (
            <div className="photo" key={ph._id}>
              <a href={photoUrl(ph)} target="_blank" rel="noreferrer"><img src={photoUrl(ph)} alt="" /></a>
              <div className="acts">
                <button onClick={() => move(i, -1)} title="Αριστερά">◀</button>
                <button onClick={() => delPhoto(ph)} title="Διαγραφή">✕</button>
                <button onClick={() => move(i, 1)} title="Δεξιά">▶</button>
              </div>
            </div>
          ))}
        </div>
        <div className={`drop ${over ? 'over' : ''}`} onClick={() => fileRef.current.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files); }}>
          {uploading ? 'Ανέβασμα…' : 'Σύρε φωτογραφίες εδώ ή κάνε κλικ (και από κινητό: κάμερα)'}
        </div>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
      </div>
    </>
  );
}
