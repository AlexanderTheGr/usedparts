import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { getToken, setToken } from './api.js';
import Login from './pages/Login.jsx';
import Vehicles from './pages/Vehicles.jsx';
import NewVehicle from './pages/NewVehicle.jsx';
import VehicleDetail from './pages/VehicleDetail.jsx';
import Parts from './pages/Parts.jsx';
import PartEdit from './pages/PartEdit.jsx';
import Templates from './pages/Templates.jsx';
import Translations from './pages/Translations.jsx';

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
        <NavLink to="/translations">Μεταφράσεις</NavLink>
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
