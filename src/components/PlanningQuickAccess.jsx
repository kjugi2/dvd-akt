import {Link} from "react-router-dom";
import useActiveOrg from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import {mayEdit,mayView,fullPage} from "../pages/permissionsUtils";
import {isOpenTask,overdueTask} from "../pages/planningUtils";
import FireTrackIcon from "./FireTrackIcon";
import "../pages/Planning.css";

export default function PlanningQuickAccess(){
 const session=useActiveOrg(),p=mayView(session,"prijedlozi"),t=mayView(session,"zadaci");
 const {data,readyBy}=useBookData(session.orgId,["prijedlozi","zadaci"]);
 if(!p&&!t)return null;
 const base="/app/"+encodeURIComponent(session.orgId);
 const newCount=data.prijedlozi.filter(r=>r.status==="Novi").length,my=data.zadaci.filter(r=>isOpenTask(r)&&!!session.clanId&&r.assigneeId===session.clanId),all=data.zadaci.filter(isOpenTask);
 return <section className="plan-quick" aria-label="Planiranje">
  <div className="plan-quick-heading"><h3>Planiranje</h3></div>
  <div className="plan-quick-grid">
   {p&&<div className="plan-quick-card"><Link to={base+"/prijedlozi"}><FireTrackIcon name="document" size={22}/><div><strong>Prijedlozi</strong><small>{readyBy.prijedlozi?newCount+" novih prijedloga":"Učitavanje…"}</small></div></Link>{mayEdit(session,"prijedlozi")&&<Link className="eq-button" to={base+"/prijedlozi?novi=1"}>+ Predloži ideju</Link>}</div>}
   {t&&<div className="plan-quick-card"><Link to={base+"/zadaci"}><FireTrackIcon name="clipboard" size={22}/><div><strong>Zadaci i nabava</strong><small>{readyBy.zadaci?all.length+" otvorenih · "+all.filter(r=>overdueTask(r)).length+" s isteklim rokom":"Učitavanje…"}</small></div></Link>{session.clanId&&<Link className="eq-button" to={base+"/zadaci?moji=1"}>Moji zadaci ({readyBy.zadaci?my.length:"—"})</Link>}{mayEdit(session,"zadaci")&&fullPage(session,"zadaci")&&<Link className="eq-button" to={base+"/zadaci?novi=1"}>+ Novi zadatak</Link>}</div>}
  </div>
 </section>;
}
