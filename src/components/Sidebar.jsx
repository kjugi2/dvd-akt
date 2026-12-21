import { NavLink } from "react-router-dom";
import logo from "/logo.png";
import {useActiveOrg} from "../hooks/useActiveOrg";
import {MODULES,mayView,mayViewYouth} from "../pages/permissionsUtils";
import FireTrackIcon,{MODULE_ICONS} from "./FireTrackIcon";
import "./Sidebar.css";

export default function Sidebar({onClose}){
  const session=useActiveOrg(),{orgId,role,active}=session;
  const base="/app/"+orgId;
  const linkClass=({isActive})=>"navlink"+(isActive?" active":"");
  const item=(to,label,icon,key=to)=><NavLink key={key} end to={to} className={linkClass}><FireTrackIcon name={icon}/><span>{label}</span></NavLink>;
  return <aside id="ft-sidebar" className="sidebar" aria-label="Glavni izbornik">
    <button id="ft-mobile-close" type="button" className="ft-menu-close" aria-label="Zatvori izbornik" onClick={onClose}>×</button>
    <img src={logo} alt="Logo"/><h2>FireTrack</h2>
    <nav onClick={e=>{if(e.target.closest("a"))onClose?.();}}>
      {role==="superadmin"?item("/superadmin","Superadmin","shield"):active&&orgId&&<>
        {item(base+"/","Početna","home")}
        {MODULES.filter(([key])=>mayView(session,key)).map(([key,label,path])=>item(base+path,label,MODULE_ICONS[key],key))}
        {mayViewYouth(session)&&item(base+"/podmladak","Djeca / podmladak","youth")}
        {role==="admin"&&item(base+"/korisnici","Korisnici i dozvole","key")}
        {role==="admin"&&item(base+"/sigurnosne-kopije","Sigurnosne kopije","backup")}
      </>}
    </nav>
  </aside>;
}
