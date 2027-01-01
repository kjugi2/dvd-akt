import {useEffect,useState} from "react";
import {NavLink} from "react-router-dom";
import {useActiveOrg} from "../hooks/useActiveOrg";
import {MODULES,NAV_GROUPS,mayView,mayViewYouth} from "../pages/permissionsUtils";
import {isYouthOrg} from "../pages/orgMode";
import FireTrackIcon,{MODULE_ICONS} from "./FireTrackIcon";
import "./Sidebar.css";

const shortLabels={oprema:"Oprema",aktivnosti:"Popis aktivnosti",vozila:"Popis vozila",posudbe:"Posudbe opreme",kontrolnaKnjiga:"Kontrolna knjiga"};
const modules=Object.fromEntries(MODULES.map(([key,label,path])=>[key,{key,label,path}]));
export default function Sidebar({onClose}){
  const session=useActiveOrg(),{orgId,role,active,isSuperAdmin}=session;
  const base="/app/"+orgId;
  const [expanded,setExpanded]=useState({});
  const visible=key=>key==="podmladak"?mayViewYouth(session):mayView(session,key);
  const adminItems=[{key:"societySettings",path:"/postavke-drustva",label:"Postavke društva",icon:"settings"},{key:"reportSettings",path:"/postavke-izvjesca",label:"Postavke izvješća",icon:"document"},{key:"accounts",path:"/korisnici",label:"Korisnici i dozvole",icon:"key"},{key:"backup",path:"/sigurnosne-kopije",label:"Sigurnosne kopije",icon:"backup"},{key:"updates",path:"/azuriranja",label:"Dnevnik ažuriranja",icon:"clock"}];
  // Every account/workspace starts collapsed. Opening groups is deliberate,
  // and navigation within the same workspace preserves the user's selection.
  useEffect(()=>setExpanded({}),[orgId,session.user?.uid]);
  const toggle=id=>setExpanded(old=>({...old,[id]:!old[id]}));
  const linkClass=child=>({isActive})=>"navlink"+(child?" nav-child":"")+(isActive?" active":"");
  const link=(to,label,icon,key=to,child=false)=><NavLink key={key} end to={to} className={linkClass(child)}><FireTrackIcon name={icon}/><span>{label}</span></NavLink>;
  const item=(key,child=false)=>{const m=modules[key];return link(base+m.path,child?(shortLabels[key]||m.label):m.label,MODULE_ICONS[key],key,child);};
  const group=g=>{
    const keys=g.keys.filter(key=>key!=="oprema"&&visible(key));
    if(!keys.length)return null;
    if(!g.icon)return keys.map(key=>item(key));
    const main=g.main&&keys.includes(g.main)?g.main:null,children=keys.filter(k=>k!==main);
    const interventionLink=g.id==="events"&&keys.includes("dogadaji");
    const hasChildren=children.length>0||interventionLink;
    const open=!!expanded[g.id],control="ft-nav-"+g.id;
    return <div className="ft-nav-group" key={g.id}>
      <div className="ft-nav-group-head">
        {main?item(main):<button type="button" className="ft-nav-section" onClick={()=>toggle(g.id)} aria-expanded={open} aria-controls={control}><FireTrackIcon name={g.icon}/><span>{g.label}</span><FireTrackIcon name="chevronDown" className="ft-nav-arrow"/></button>}
        {main&&hasChildren&&<button type="button" aria-label={(open?"Zatvori ":"Otvori ")+g.label} className="ft-nav-expand" onClick={()=>toggle(g.id)} aria-controls={control} aria-expanded={open}><FireTrackIcon name="chevronDown"/></button>}
      </div>
      {hasChildren&&<div className="ft-nav-children" id={control} hidden={!open}>{interventionLink&&link(base+"/intervencije","Intervencije","flame","intervencije",true)}{children.map(k=>item(k,true))}{g.id==="equipment"&&visible("inventar")&&link(base+"/kategorije-opreme","Kategorija opreme","list","equipment-categories",true)}</div>}
    </div>;
  };
  return <aside id="ft-sidebar" className="sidebar" aria-label="Glavni izbornik">
    <button id="ft-mobile-close" type="button" className="ft-menu-close" aria-label="Zatvori izbornik" onClick={onClose}>×</button>
    <div className="ft-sidebar-brand" aria-label="FireTrack"><span>Fire</span>Track</div>
    <nav onClick={e=>{if(e.target.closest("a"))onClose?.();}}>
      {role==="superadmin"?<>{link("/superadmin","DVD društva","building")}{link("/superadmin/azuriranja","Dnevnik ažuriranja","clock")}</>:active&&orgId&&<>
        {isSuperAdmin&&link("/superadmin","Povratak u SuperAdmin","shield")}
        {link(base+"/","Početna","home")}
        {link(base+"/obavijesti","Obavijesti","bell")}
        {isYouthOrg(session)?[["oglasnaPloca","Oglasna ploča","megaphone","/oglasna-ploca"],["kalendar","Kalendar","calendar","/kalendar"],["dogadaji","Aktivnosti","calendar","/dogadaji"],["podmladak","Djeca i mladež","youth","/podmladak"],["clanovi","Mentori i voditelji","users","/mentori"],["clanovi","Svi članovi","users","/clanovi"],["dogadaji","Natjecanja","trophy","/natjecanja"],["statistika","Statistika","chart","/statistika"],["izvjestajiSjednica","Izvještaji","document","/izvjestaji-sjednica"],...(role!=="admin"?[["postavkeDrustva","Postavke društva","settings","/postavke-drustva"]]:[])].filter(([key])=>visible(key)).map(([key,label,icon,path])=>link(base+path,label,icon,path)):NAV_GROUPS.filter(g=>g.id!=="society"||role!=="admin").map(group)}
        {role==="admin"&&<div className="ft-nav-group ft-nav-admin">
          <button type="button" className="ft-nav-section" aria-expanded={!!expanded.admin} aria-controls="ft-nav-admin" onClick={()=>toggle("admin")}><FireTrackIcon name="settings"/><span>Administracija</span><FireTrackIcon name="chevronDown" className="ft-nav-arrow"/></button>
          <div className="ft-nav-children" id="ft-nav-admin" hidden={!expanded.admin}>{adminItems.map(m=>link(base+m.path,m.label,m.icon,m.key,true))}</div>
        </div>}
      </>}
      {active&&link("/moj-profil","Moj profil","user")}
    </nav>
  </aside>;
}
