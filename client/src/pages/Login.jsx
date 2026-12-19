import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, setToken } from '../api.js';

export default function Login() {
  const nav = useNavigate();
  const [f, setF] = useState({ username: '', password: '' });
  const [err, setErr] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    try {
      const r = await api('/auth/login', { method: 'POST', body: f });
      setToken(r.token);
      nav('/vehicles');
    } catch (e) { setErr(e.message); }
  };
  return (
    <div className="login-page">
    <form className="card login" onSubmit={submit}>
      <h1>UsedParts</h1>
      <p className="muted login-sub">Διαχείριση μεταχειρισμένων ανταλλακτικών</p>
      <label>Χρήστης<input value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} autoFocus /></label>
      <br />
      <label>Κωδικός<input type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
      {err && <div className="error">{err}</div>}
      <br />
      <button className="btn primary">Σύνδεση</button>
    </form>
    </div>
  );
}
