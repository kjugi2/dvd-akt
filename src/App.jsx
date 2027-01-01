import {scopedCollection} from "./services/orgQueries.js";
import {PushSession} from "./pwa/PushSettings";
// src/App.jsx
import { useEffect, useState } from "react";
import { Routes, Route, Navigate, Outlet, useLocation } from "react-router-dom";

import AppShell from "./components/AppShell";
import AuthGate from "./components/AuthGate";
import SessionTimeout from "./components/SessionTimeout";

import SuperAdminGate from "./components/SuperAdminGate";
import SuperAdmin from "./pages/SuperAdmin";
import SuperAdminOrg from "./pages/SuperAdminOrg";
import UpdateLog from "./pages/UpdateLog";

import OrgGate from "./components/OrgGate";
import OrgRedirect from "./components/OrgRedirect";
import AppOrgRoutes from "./components/AppOrgRoutes";

import "react-datepicker/dist/react-datepicker.css";
import "./App.css";
import "./Mobile.css";
import "./Theme.css";

import { useActiveOrg, ActiveOrgProvider } from "./hooks/useActiveOrg";

/* Pages */
import Prijava from "./pages/Prijava";
import Registracija from "./pages/Registracija";
import MojProfil from "./pages/MojProfil";
import OrgChooser from "./pages/OrgChooser";
import LegalPage from "./pages/LegalPage";

/* Firestore API */
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "./lib/firebase";
import { mayView } from "./pages/permissionsUtils";
import {isTerminalPath} from "./pages/terminalUtils";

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
  const session = useActiveOrg();
  const { loading, orgId, role, user, permissions } = session;

  const pathname=useLocation().pathname;
  const terminal=isTerminalPath(pathname)&&session.orgType!=="youth";
  const grantKey=JSON.stringify(permissions)+":"+session.orgType;
  const scope=orgId+":"+role+":"+user?.uid+":"+grantKey+":"+terminal;
  const [dataScope,setDataScope]=useState("");
  useEffect(()=>{
    setClanovi([]);setVozila([]);setDogadaji([]);setOprema([]);setSkladiste([]);setZaduzenja([]);setDataScope(scope);
    if(loading||!orgId||role==="superadmin"||terminal)return;
    let live=true;
    const stops=[["clanovi",setClanovi],["vozila",setVozila],["dogadaji",setDogadaji]].filter(([name])=>mayView(session,name)).map(([name,set])=>
      onSnapshot(scopedCollection(db,orgId,name,session.orgType),{includeMetadataChanges:true},snap=>{
        if(live&&!snap.metadata.fromCache)set(snap.docs.map(d=>({...d.data(),id:d.id})));
      },()=>{if(live)set([]);}));
    return()=>{live=false;stops.forEach(stop=>stop());};
  },[loading,orgId,role,user?.uid,grantKey,terminal]);

  if(session.needsChoice)return <Navigate to="/odabir-drustva" replace/>;
  return (
    <AppShell>
      <Routes>
        {/* Glavne rute po DVD-u */}
        <Route
          path="/app/:orgId/*"
          element={
            <OrgGate>
              <AppOrgRoutes key={orgId+":"+role+":"+grantKey}
                clanovi={dataScope===scope?clanovi:[]}
                setClanovi={setClanovi}
                vozila={dataScope===scope?vozila:[]}
                setVozila={setVozila}
                oprema={dataScope===scope?oprema:[]}
                setOprema={setOprema}
                dogadaji={dataScope===scope?dogadaji:[]}
                setDogadaji={setDogadaji}
                skladiste={dataScope===scope?skladiste:[]}
                setSkladiste={setSkladiste}
                zaduzenja={dataScope===scope?zaduzenja:[]}
                setZaduzenja={setZaduzenja}
              />
            </OrgGate>
          }
        />

        <Route path="/moj-profil" element={<MojProfil key={scope+":"+session.clanId}/>} />
        <Route path="/obavijesti" element={<OrgRedirect to="/obavijesti"/>}/>
        {/* Legacy rute (Sidebar linkovi) */}
        <Route path="/" element={<OrgRedirect to="/" />} />
        <Route path="/dogadaji" element={<OrgRedirect to="/dogadaji" />} />
        <Route path="/dogadaji-oprema" element={<OrgRedirect to="/dogadaji-oprema" />} />
        <Route path="/dogadaji-aktivnosti" element={<OrgRedirect to="/dogadaji-aktivnosti" />} />
        <Route path="/statistika" element={<OrgRedirect to="/statistika" />} />
        <Route path="/clanovi" element={<OrgRedirect to="/clanovi" />} />
        <Route path="/podmladak" element={<OrgRedirect to="/podmladak" />} />
        <Route path="/vozila" element={<OrgRedirect to="/vozila" />} />
        <Route path="/kilometar-knjizica" element={<OrgRedirect to="/kilometar-knjizica" />} />
        <Route path="/odrzavanje-vozila" element={<OrgRedirect to="/odrzavanje-vozila" />} />
        <Route path="/posudbe" element={<OrgRedirect to="/posudbe" />} />
        <Route path="/knjiga-zaduzenja" element={<OrgRedirect to="/knjiga-zaduzenja" />} />
        <Route path="/masovno-zaduzivanje" element={<OrgRedirect to="/masovno-zaduzivanje" />} />
        <Route path="/kontrolna-knjiga" element={<OrgRedirect to="/kontrolna-knjiga" />} />
        <Route path="/inventura" element={<OrgRedirect to="/inventura" />} />
        <Route path="/izvjestaji-sjednica" element={<OrgRedirect to="/izvjestaji-sjednica" />} />
        <Route path="/korisnici" element={<OrgRedirect to="/korisnici" />} />
        <Route path="/atesti" element={<OrgRedirect to="/atesti" />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

/* ========== ROOT ROUTER ========== */
function AppRouter() {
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
      <Route path="/odabir-drustva" element={<AuthGate><OrgChooser/></AuthGate>}/>
      <Route path="/privatnost" element={<LegalPage kind="privacy" />} />
      <Route path="/uvjeti-koristenja" element={<LegalPage kind="terms" />} />
      <Route path="/ugovor-obrada-podataka" element={<LegalPage kind="dpa" />} />

      {/* The same protected shell remains mounted between superadmin pages. */}
      <Route
        path="/superadmin"
        element={
          <AuthGate>
            <SuperAdminGate>
              <AppShell title="Superadministracija" icon="shield"><Outlet /></AppShell>
            </SuperAdminGate>
          </AuthGate>
        }
      >
        <Route index element={<SuperAdmin />} />
        <Route path="azuriranja" element={<UpdateLog />} />
        <Route path=":orgId" element={<SuperAdminOrg />} />
      </Route>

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
export default function App(){return <ActiveOrgProvider><PushSession/><SessionTimeout><AppRouter/></SessionTimeout></ActiveOrgProvider>;}
