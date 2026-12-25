import { useEffect, useRef, useState } from "react";
import { Link,useLocation } from "react-router-dom";
import { useActiveOrg } from "../hooks/useActiveOrg";
import {CommunicationProvider,NotificationBell} from "./CommunicationCenter";
import Sidebar from "./Sidebar";
import Footer from "./Footer";
import UserBadge from "./UserBadge";
import FireTrackIcon from "./FireTrackIcon";
import {mayView} from "../pages/permissionsUtils";
import {isTerminalPath,terminalReturnPath} from "../pages/terminalUtils";

// Both DVD workspaces and superadmin share the same navigation, theme and account header.
export default function AppShell({ children, title, icon = "building" }) {
  const [menuOpen,setMenuOpen]=useState(false);
  const menuButton=useRef(null);
  const contentRef=useRef(null);
  const {pathname,search}=useLocation();
  const closeMenu=()=>{setMenuOpen(false);if(window.matchMedia("(max-width: 800px)").matches)menuButton.current?.focus();};
  useEffect(()=>{setMenuOpen(false);if(title)contentRef.current?.scrollTo(0,0);},[pathname,title]);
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
  const session=useActiveOrg();
  const { orgName, user,isSuperAdmin,orgId } = session;
  const heading = title || orgName || "FireTrack";
  const themeKey=user?.uid?"firetrack:theme:"+user.uid:null;
  const [themeState,setThemeState]=useState({key:null,theme:"light"});
  const preference=()=>{try{return themeKey&&localStorage.getItem(themeKey)==="dark"?"dark":"light";}catch{return "light";}};
  const theme=themeState.key===themeKey?themeState.theme:preference();
  function chooseTheme(next){setThemeState({key:themeKey,theme:next});try{if(themeKey)localStorage.setItem(themeKey,next);}catch{}}

  if(isTerminalPath(pathname))return <div className="app-container ft-terminal-shell" data-ft-theme={theme}>{children}</div>;
  const returnTo=terminalReturnPath(pathname+search);
  return (
    <CommunicationProvider><div className={"app-container"+(menuOpen?" ft-menu-open":"")} data-ft-theme={theme}>
      <Sidebar onClose={closeMenu} />
      {menuOpen&&<button type="button" className="ft-menu-backdrop" aria-label="Zatvori izbornik" tabIndex={-1} onClick={closeMenu}/>}

      <div className="main-content">
        <div className="ft-topbar">
          <div className="ft-topbar-left">
            <button type="button" ref={menuButton} className="ft-menu-toggle" aria-label="Otvori izbornik" aria-controls="ft-sidebar" aria-expanded={menuOpen} onClick={()=>setMenuOpen(true)}><span aria-hidden="true">☰</span></button>
            <div className="ft-org-identity" title={heading}>
              <span className="ft-org-icon"><FireTrackIcon name={icon} size={20}/></span>
              <span className="ft-topbar-title ft-org-title">{heading}</span>
            </div>
          </div>
          <div className="ft-topbar-right">
            <div className="ft-theme-switch" role="group" aria-label="Tema aplikacije">
              {["light","dark"].map(mode=><button type="button" key={mode} aria-pressed={mode===theme} title={mode==="light"?"Svijetla tema":"Tamna tema"} className="ft-theme-option" onClick={()=>chooseTheme(mode)}><FireTrackIcon name={mode==="light"?"sun":"moon"}/><span>{mode==="light"?"Svijetla":"Tamna"}</span></button>)}
            </div><NotificationBell/><UserBadge showOrganization={false}/>
          </div>
        </div>

        <div className="content content--fluid" ref={contentRef}>
          {returnTo&&mayView(session,"terminal")&&<div className="ft-terminal-return"><Link to={returnTo}>← Povratak na terminal</Link><span>Prije povratka spremi unos.</span></div>}
          {isSuperAdmin&&orgId&&<div className="ft-super-workspace"><span><FireTrackIcon name="shield" size={18}/> Radiš kao SuperAdmin u društvu <strong>{orgName}</strong></span><Link to={"/superadmin/"+encodeURIComponent(orgId)}>Povratak u SuperAdmin</Link></div>}
          {children}
        </div>

        <Footer />
      </div>
    </div></CommunicationProvider>
  );
}
