import { useEffect, useRef, useState } from "react";
import { Link,useLocation } from "react-router-dom";
import { useActiveOrg } from "../hooks/useActiveOrg";
import {CommunicationProvider,NotificationBell} from "./CommunicationCenter";
import {MemberViewContext,MemberNav} from "./MemberView";
import {MOBILE_TOUCH_QUERY,isMobileDevice,memberViewKey,readMemberView,writeMemberView,memberViewState} from "../pages/memberHomeUtils";
import "../pages/MemberHome.css";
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
  useEffect(()=>{setMenuOpen(false);contentRef.current?.scrollTo(0,0);},[pathname,title]);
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

  const detectMobile=()=>isMobileDevice({
    mobileHint:typeof navigator!=="undefined"&&navigator.userAgentData?.mobile,
    userAgent:typeof navigator!=="undefined"?navigator.userAgent:"",
    touchViewport:typeof window!=="undefined"&&window.matchMedia(MOBILE_TOUCH_QUERY).matches,
  });
  const [mobile,setMobile]=useState(detectMobile);
  useEffect(()=>{
    const media=window.matchMedia(MOBILE_TOUCH_QUERY);
    const update=()=>setMobile(detectMobile());
    update();media.addEventListener("change",update);
    return()=>media.removeEventListener("change",update);
  },[]);
  const viewKey=memberViewKey(session);
  const [view,setView]=useState({key:null,mode:"compact"});
  const storedMode=()=>{try{return readMemberView(window.localStorage,viewKey);}catch{return "compact";}};
  const mode=view.key===viewKey?view.mode:storedMode();
  const returnTo=terminalReturnPath(pathname+search);
  const {compact,canChoose:eligible}=memberViewState(session,{mobile,standalone:!!title,mode});
  const setFull=next=>{
    if(!eligible)return;
    const mode=next?"full":"compact";
    setView({key:viewKey,mode});setMenuOpen(false);
    try{writeMemberView(window.localStorage,viewKey,mode);}catch{}
  };
  if(isTerminalPath(pathname))return <div className="app-container ft-terminal-shell" data-ft-theme={theme}>{children}</div>;
  return (
    <MemberViewContext.Provider value={{compact,canFull:eligible,setFull}}><CommunicationProvider><div className={"app-container"+(compact?" ft-member-shell":"")+(menuOpen&&!compact?" ft-menu-open":"")} data-ft-theme={theme}>
      {!compact&&<Sidebar onClose={closeMenu} />}
      {menuOpen&&!compact&&<button type="button" className="ft-menu-backdrop" aria-label="Zatvori izbornik" tabIndex={-1} onClick={closeMenu}/>}

      <div className="main-content">
        <div className="ft-topbar">
          <div className="ft-topbar-left">
            {!compact&&<button type="button" ref={menuButton} className="ft-menu-toggle" aria-label="Otvori izbornik" aria-controls="ft-sidebar" aria-expanded={menuOpen} onClick={()=>setMenuOpen(true)}><span aria-hidden="true">☰</span></button>}
            <div className="ft-org-identity" title={heading}>
              {compact?<span className="ft-member-brand"><b>Fire</b>Track</span>:<span className="ft-org-icon"><FireTrackIcon name={icon} size={20}/></span>}
              <span className="ft-topbar-title ft-org-title">{heading}</span>
              {!isSuperAdmin&&session.memberships?.length>1&&<Link className="ft-org-switch-link" aria-label="Promijeni društvo" title="Promijeni društvo" to="/odabir-drustva"><FireTrackIcon name="chevron" size={17}/><span>Promijeni</span></Link>}
            </div>
          </div>
          <div className="ft-topbar-right">
            <div className="ft-theme-switch" role="group" aria-label="Tema aplikacije">
              {["light","dark"].map(mode=><button type="button" key={mode} aria-pressed={mode===theme} title={mode==="light"?"Svijetla tema":"Tamna tema"} className="ft-theme-option" onClick={()=>chooseTheme(mode)}><FireTrackIcon name={mode==="light"?"sun":"moon"}/><span>{mode==="light"?"Svijetla":"Tamna"}</span></button>)}
            </div><NotificationBell/><UserBadge showOrganization={false}/>
          </div>
        </div>

        <div className="content content--fluid" ref={contentRef}>
          {!isSuperAdmin&&session.memberships?.length>1&&orgId&&<div className="ft-org-mobile-context"><span><FireTrackIcon name="building" size={16}/> <strong>{orgName}</strong></span><Link to="/odabir-drustva">Promijeni DVD</Link></div>}
          {returnTo&&mayView(session,"terminal")&&<div className="ft-terminal-return"><Link to={returnTo}>← Povratak na terminal</Link><span>Prije povratka spremi unos.</span></div>}
          {isSuperAdmin&&orgId&&<div className="ft-super-workspace"><span><FireTrackIcon name="shield" size={18}/> Radiš kao SuperAdmin u društvu <strong>{orgName}</strong></span><Link to={"/superadmin/"+encodeURIComponent(orgId)}>Povratak u SuperAdmin</Link></div>}
          {!compact&&!title&&orgId&&eligible&&!returnTo&&<div className="ft-member-switchback"><button type="button" onClick={()=>setFull(false)}><FireTrackIcon name="user"/> Pojednostavljeni prikaz</button></div>}
          {children}
        </div>

        {compact?<MemberNav/>:<Footer />}
      </div>
    </div></CommunicationProvider></MemberViewContext.Provider>
  );
}
