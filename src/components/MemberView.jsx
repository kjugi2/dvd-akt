import {createContext,useContext} from "react";
import {Link,useLocation} from "react-router-dom";
import useActiveOrg from "../hooks/useActiveOrg";
import {mayView} from "../pages/permissionsUtils";
import {canScan} from "../pages/memberHomeUtils";
import FireTrackIcon from "./FireTrackIcon";
export const MemberViewContext=createContext({compact:false,canFull:false,setFull:()=>{}});
export const useMemberView=()=>useContext(MemberViewContext);
export function MemberNav(){
 const session=useActiveOrg(),location=useLocation(),base="/app/"+encodeURIComponent(session.orgId);
 const links=[["home","Početna",base],...(mayView(session,"kalendar")?[["calendar","Kalendar",base+"/kalendar"]]:[]),...(canScan(session)?[["qr","Skeniraj",base+"/popis-opreme?scan=1"]]:[]),["bell","Obavijesti",base+"/obavijesti"],["user","Profil","/moj-profil"]];
 return <nav className="ft-member-nav" aria-label="Članska navigacija">{links.map(([icon,label,to])=>{
 const active=location.pathname.replace(/\/$/,"")===to.split("?")[0];
 return <Link key={icon} to={to} aria-current={active?"page":undefined}><FireTrackIcon name={icon} size={23}/><span>{label}</span></Link>;
 })}</nav>;
}
