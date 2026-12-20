import { NavLink } from "react-router-dom";
import logo from "/logo.png";
import {useActiveOrg} from "../hooks/useActiveOrg";
import {MODULES,mayView,mayViewYouth} from "../pages/permissionsUtils";
export default function Sidebar({onClose}){
  const session=useActiveOrg(),{orgId,role,active}=session;
  const base="/app/"+orgId;
  const linkClass=({isActive})=>"navlink"+(isActive?" active":"");
  return <aside id="ft-sidebar" className="sidebar" aria-label="Glavni izbornik"><button id="ft-mobile-close" type="button" className="ft-menu-close" aria-label="Zatvori izbornik" onClick={onClose}>×</button><img src={logo} alt="Logo"/><h2>FireTrack</h2><nav onClick={e=>{if(e.target.closest("a"))onClose?.();}}>
    {role==="superadmin"?<NavLink to="/superadmin" className={linkClass}>Superadmin</NavLink>:active&&orgId&&<>
      <NavLink to={base+"/"} end className={linkClass}>Početna</NavLink>
      {MODULES.filter(([key])=>mayView(session,key)).map(([key,label,path])=><NavLink key={key} end to={base+path} className={linkClass}>{label}</NavLink>)}
      {mayViewYouth(session)&&<NavLink to={base+"/podmladak"} className={linkClass}>Djeca / podmladak</NavLink>}
      {role==="admin"&&<NavLink to={base+"/korisnici"} className={linkClass}>Korisnici i dozvole</NavLink>}
    </>}
  </nav></aside>;
}
