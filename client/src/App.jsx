import { useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api, getToken, setToken } from './api.js';
import Login from './pages/Login.jsx';
import Vehicles from './pages/Vehicles.jsx';
import NewVehicle from './pages/NewVehicle.jsx';
import VehicleDetail from './pages/VehicleDetail.jsx';
import Parts from './pages/Parts.jsx';
import PartEdit from './pages/PartEdit.jsx';
import Templates from './pages/Templates.jsx';
import Translations from './pages/Translations.jsx';

const KIND_LABEL = { article: 'κατηγορίες / είδη', group: 'σχέδια', equipment: 'εξοπλισμός', term: 'γλωσσάρι' };

// «Μεταφράσεις» στο μενού με ένδειξη: νέες λέξεις χωρίς μετάφραση (πορτοκαλί) ή προς έγκριση (γκρι)
function TranslationsLink() {
  const loc = useLocation();
  const [s, setS] = useState(null);
  useEffect(() => {
    let alive = true;
    const load = () => api('/translations/summary').then((d) => alive && setS(d)).catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(t); };
  }, [loc.pathname]);
  const kinds = Object.entries(s?.kinds || {});
  const fresh = kinds.reduce((n, [, k]) => n + (k.untranslated || 0), 0);
  const review = kinds.reduce((n, [, k]) => n + (k.toReview || 0), 0);
  const title = kinds.filter(([, k]) => k.untranslated || k.toReview)
    .map(([kind, k]) => `${KIND_LABEL[kind] || kind}: ${k.untranslated} νέες, ${k.toReview} προς έγκριση`).join('\n');
  return (
    <NavLink to="/translations" title={title || undefined}>
      Μεταφράσεις
      {fresh > 0 ? <span className="nav-badge new">{fresh}</span> : review > 0 ? <span className="nav-badge">{review}</span> : null}
      {s?.job?.running && <span className="nav-badge run">AI…</span>}
    </NavLink>
  );
}

function Shell({ children }) {
  const nav = useNavigate();
  return (
    <div className="shell">
      <aside>
        <div className="brand">UsedParts</div>
        <NavLink to="/vehicles/new" className="btn primary block">+ Νέο όχημα</NavLink>
        <NavLink to="/vehicles">Οχήματα</NavLink>
        <NavLink to="/parts">Ανταλλακτικά</NavLink>
        <NavLink to="/templates">Πρότυπα τίτλων</NavLink>
        <TranslationsLink />
        <button className="link logout" onClick={() => { setToken(null); nav('/login'); }}>Αποσύνδεση</button>
      </aside>
      <main>{children}</main>
    </div>
  );
}

const Private = ({ children }) => (getToken() ? <Shell>{children}</Shell> : <Navigate to="/login" replace />);

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/vehicles" element={<Private><Vehicles /></Private>} />
      <Route path="/vehicles/new" element={<Private><NewVehicle /></Private>} />
      <Route path="/vehicles/:id" element={<Private><VehicleDetail /></Private>} />
      <Route path="/parts" element={<Private><Parts /></Private>} />
      <Route path="/parts/:id" element={<Private><PartEdit /></Private>} />
      <Route path="/templates" element={<Private><Templates /></Private>} />
      <Route path="/translations" element={<Private><Translations /></Private>} />
      <Route path="*"element={<Navigate to="/vehicles" replace />} />
    </Routes>
  );
}
