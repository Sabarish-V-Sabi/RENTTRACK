import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import Properties from "./pages/Properties";
import Tenants from "./pages/Tenants";
import RentPayments from "./pages/RentPayments";
import Maintenance from "./pages/Maintenance";
import Leases from "./pages/Leases";
import Reports from "./pages/Reports";
import MyProperty from "./pages/MyProperty";
import Settings from "./pages/Settings";

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/properties" element={<Properties />} />
        <Route path="/tenants" element={<Tenants />} />
        <Route path="/rent-payments" element={<RentPayments />} />
        <Route path="/maintenance" element={<Maintenance />} />
        <Route path="/leases" element={<Leases />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/my-property" element={<MyProperty />} />
        <Route path="/settings" element={<Settings />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;