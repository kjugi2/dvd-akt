// src/App.jsx
import { useEffect, useRef, useState } from "react";
import { Routes, Route, Navigate, useLocation } from "react-router-dom";

import Sidebar from "./components/Sidebar";
import Footer from "./components/Footer";
import AuthGate from "./components/AuthGate";
import UserBadge from "./components/UserBadge.jsx";
import FireTrackIcon from "./components/FireTrackIcon";

import SuperAdminGate from "./components/SuperAdminGate";
import SuperAdmin from "./pages/SuperAdmin";
import SuperAdminOrg from "./pages/SuperAdminOrg";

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

/* Firestore API */
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "./lib/firebase";
import { mayView } from "./pages/permissionsUtils";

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
  const [menuOpen,setMenuOpen]=useState(false);
  const menuButton=useRef(null);
  const {pathname}=useLocation();
  const closeMenu=()=>{setMenuOpen(false);if(window.matchMedia("(max-width: 800px)").matches)menuButton.current?.focus();};
  useEffect(()=>{setMenuOpen(false);},[pathname]);
  useEffect(()=>{
    if(!menuOpen)return;
    document.getElementById("ft-mobile-close")?.focus();
    const key=e=>{if(e.key==="Escape"){e.preventDefault();closeMenu();}};
    const media=window.matchMedia("(max-width: 800px)");
    const resize=()=>{if(!media.matches)setMenuOpen(false);};
    document.addEventListener("keydown",key);
    media.addEventListener("change",resize);
    return()=>{document.removeEventListener("keydown",key);media.removeEventListener("change",resize);};
  },[menuOpen]);
  const session = useActiveOrg();
  const { loading, orgId, orgName, role, user, permissions } = session;
  const themeKey=user?.uid?"firetrack:theme:"+user.uid:null;
  const [themeState,setThemeState]=useState({key:null,theme:"light"});
  const preference=()=>{try{return themeKey&&localStorage.getItem(themeKey)==="dark"?"dark":"light";}catch{return "light";}};
  const theme=themeState.key===themeKey?themeState.theme:preference();
  function chooseTheme(next){setThemeState({key:themeKey,theme:next});try{if(themeKey)localStorage.setItem(themeKey,next);}catch{}}

  const grantKey=JSON.stringify(permissions);
  const scope=orgId+":"+role+":"+user?.uid+":"+grantKey;
  const [dataScope,setDataScope]=useState("");
  useEffect(()=>{
    setClanovi([]);setVozila([]);setDogadaji([]);setOprema([]);setSkladiste([]);setZaduzenja([]);setDataScope(scope);
    if(loading||!orgId||role==="superadmin")return;
    let live=true;
    const stops=[["clanovi",setClanovi],["vozila",setVozila],["dogadaji",setDogadaji]].filter(([name])=>mayView(session,name)).map(([name,set])=>
      onSnapshot(collection(db,"orgs",orgId,name),{includeMetadataChanges:true},snap=>{
        if(live&&!snap.metadata.fromCache)set(snap.docs.map(d=>({...d.data(),id:d.id})));
      },()=>{if(live)set([]);}));
    return()=>{live=false;stops.forEach(stop=>stop());};
  },[loading,orgId,role,user?.uid,grantKey]);

  return (
    <div className={"app-container"+(menuOpen?" ft-menu-open":"")} data-ft-theme={theme}>
      <Sidebar onClose={closeMenu} />
      {menuOpen&&<button type="button" className="ft-menu-backdrop" aria-label="Zatvori izbornik" tabIndex={-1} onClick={closeMenu}/>}

      <div className="main-content">
        {/* ✅ TOP BAR (crna linija gore) */}
        <div className="ft-topbar">
          <div className="ft-topbar-left">
            <button type="button" ref={menuButton} className="ft-menu-toggle" aria-label="Otvori izbornik" aria-controls="ft-sidebar" aria-expanded={menuOpen} onClick={()=>setMenuOpen(true)}><span aria-hidden="true">☰</span></button>
            <div className="ft-org-identity" title={orgName||"FireTrack"}>
              <span className="ft-org-icon"><FireTrackIcon name="building" size={20}/></span>
              <span className="ft-topbar-title ft-org-title">{orgName||"FireTrack"}</span>
            </div>
          </div>
          <div className="ft-topbar-right">
            <div className="ft-theme-switch" role="group" aria-label="Tema aplikacije">
              {["light","dark"].map(mode=><button type="button" key={mode} aria-pressed={mode===theme} title={mode==="light"?"Svijetla tema":"Tamna tema"} className="ft-theme-option" onClick={()=>chooseTheme(mode)}><FireTrackIcon name={mode==="light"?"sun":"moon"}/><span>{mode==="light"?"Svijetla":"Tamna"}</span></button>)}
            </div><UserBadge showOrganization={false}/>
          </div>
        </div>

        <div className="content content--fluid">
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
        </div>

        <Footer />
      </div>
    </div>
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
export default function App(){return <ActiveOrgProvider><AppRouter/></ActiveOrgProvider>;}
