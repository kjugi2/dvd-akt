// src/App.jsx
import { useEffect, useState } from "react";
import { Routes, Route, Navigate } from "react-router-dom";

import Sidebar from "./components/Sidebar";
import Footer from "./components/Footer";
import AuthGate from "./components/AuthGate";
import UserBadge from "./components/UserBadge.jsx";

import SuperAdminGate from "./components/SuperAdminGate";
import SuperAdmin from "./pages/SuperAdmin";
import SuperAdminOrg from "./pages/SuperAdminOrg";

import OrgGate from "./components/OrgGate";
import OrgRedirect from "./components/OrgRedirect";
import AppOrgRoutes from "./components/AppOrgRoutes";

import "react-datepicker/dist/react-datepicker.css";
import "./App.css";

import { useActiveOrg } from "./hooks/useActiveOrg";

/* Pages */
import Prijava from "./pages/Prijava";
import Registracija from "./pages/Registracija";

/* Firestore API */
import { ClanoviAPI, VozilaAPI, DogadajiAPI } from "./services/db";

/* ========== APP LAYOUT (za org dio) ========== */
function AppLayout({
  clanovi,
  setClanovi,
  vozila,
  setVozila,
  oprema,
  setOprema,
  dogadaji,
  setDogadaji,
  skladiste,
  setSkladiste,
  zaduzenja,
  setZaduzenja,
}) {
  const { loading, orgId, role } = useActiveOrg();

  // Očisti stare podatke kad nema orgId ili si superadmin
  useEffect(() => {
    if (loading) return;

    const clearAll = () => {
      setClanovi([]);
      setVozila([]);
      setOprema([]);
      setDogadaji([]);
      setSkladiste([]);
      setZaduzenja([]);
    };

    if (!orgId || role === "superadmin") {
      clearAll();
      return;
    }

    // promjena orga -> reset prije sub
    clearAll();
  }, [
    loading,
    orgId,
    role,
    setClanovi,
    setVozila,
    setOprema,
    setDogadaji,
    setSkladiste,
    setZaduzenja,
  ]);

  // Subscribe PO DVD-u (trenutno samo ova 3)
  useEffect(() => {
    if (loading) return;
    if (!orgId) return;
    if (role === "superadmin") return;

    let unsubClanovi = null;
    let unsubVozila = null;
    let unsubDogadaji = null;

    (async () => {
      unsubClanovi = await ClanoviAPI.subscribe(orgId, (list) => setClanovi(list));
      unsubVozila = await VozilaAPI.subscribe(orgId, (list) => setVozila(list));
      unsubDogadaji = await DogadajiAPI.subscribe(orgId, (list) => setDogadaji(list));
    })();

    return () => {
      if (typeof unsubClanovi === "function") unsubClanovi();
      if (typeof unsubVozila === "function") unsubVozila();
      if (typeof unsubDogadaji === "function") unsubDogadaji();
    };
  }, [loading, orgId, role, setClanovi, setVozila, setDogadaji]);

  return (
    <div className="app-container">
      <Sidebar />

      <div className="main-content">
        {/* ✅ TOP BAR (crna linija gore) */}
        <div className="ft-topbar">
          <div className="ft-topbar-left">
            <span className="ft-topbar-title"></span>
          </div>
          <div className="ft-topbar-right">
            <UserBadge />
          </div>
        </div>

        <div className="content content--fluid">
          <Routes>
            {/* Glavne rute po DVD-u */}
            <Route
              path="/app/:orgId/*"
              element={
                <OrgGate>
                  <AppOrgRoutes
                    clanovi={clanovi}
                    setClanovi={setClanovi}
                    vozila={vozila}
                    setVozila={setVozila}
                    oprema={oprema}
                    setOprema={setOprema}
                    dogadaji={dogadaji}
                    setDogadaji={setDogadaji}
                    skladiste={skladiste}
                    setSkladiste={setSkladiste}
                    zaduzenja={zaduzenja}
                    setZaduzenja={setZaduzenja}
                  />
                </OrgGate>
              }
            />

            {/* Legacy rute (Sidebar linkovi) */}
            <Route path="/" element={<OrgRedirect to="/" />} />
            <Route path="/dogadaji" element={<OrgRedirect to="/dogadaji" />} />
            <Route path="/dogadaji-oprema" element={<OrgRedirect to="/dogadaji-oprema" />} />
            <Route path="/dogadaji-aktivnosti" element={<OrgRedirect to="/dogadaji-aktivnosti" />} />
            <Route path="/statistika" element={<OrgRedirect to="/statistika" />} />
            <Route path="/clanovi" element={<OrgRedirect to="/clanovi" />} />
            <Route path="/vozila" element={<OrgRedirect to="/vozila" />} />
            <Route path="/knjiga-zaduzenja" element={<OrgRedirect to="/knjiga-zaduzenja" />} />
            <Route path="/masovno-zaduzivanje" element={<OrgRedirect to="/masovno-zaduzivanje" />} />
            <Route path="/kontrolna-knjiga" element={<OrgRedirect to="/kontrolna-knjiga" />} />
            <Route path="/inventura" element={<OrgRedirect to="/inventura" />} />
            <Route path="/izvjestaji-sjednica" element={<OrgRedirect to="/izvjestaji-sjednica" />} />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>

        <Footer />
      </div>
    </div>
  );
}

/* ========== ROOT ROUTER ========== */
export default function App() {
  const [clanovi, setClanovi] = useState([]);
  const [vozila, setVozila] = useState([]);
  const [oprema, setOprema] = useState([]);
  const [dogadaji, setDogadaji] = useState([]);
  const [skladiste, setSkladiste] = useState([]);
  const [zaduzenja, setZaduzenja] = useState([]);

  return (
    <Routes>
      {/* Public auth pages */}
      <Route path="/prijava" element={<Prijava />} />
      <Route path="/registracija" element={<Registracija />} />

      {/* Superadmin pages */}
      <Route
        path="/superadmin"
        element={
          <AuthGate>
            <SuperAdminGate>
              <SuperAdmin />
            </SuperAdminGate>
          </AuthGate>
        }
      />
      <Route
        path="/superadmin/:orgId"
        element={
          <AuthGate>
            <SuperAdminGate>
              <SuperAdminOrg />
            </SuperAdminGate>
          </AuthGate>
        }
      />

      {/* Everything else */}
      <Route
        path="/*"
        element={
          <AuthGate>
            <AppLayout
              clanovi={clanovi}
              setClanovi={setClanovi}
              vozila={vozila}
              setVozila={setVozila}
              oprema={oprema}
              setOprema={setOprema}
              dogadaji={dogadaji}
              setDogadaji={setDogadaji}
              skladiste={skladiste}
              setSkladiste={setSkladiste}
              zaduzenja={zaduzenja}
              setZaduzenja={setZaduzenja}
            />
          </AuthGate>
        }
      />
    </Routes>
  );
}