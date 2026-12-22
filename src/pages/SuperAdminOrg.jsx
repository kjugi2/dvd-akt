import {useEffect,useState} from "react";
import {Link,useParams} from "react-router-dom";
import {doc,onSnapshot} from "firebase/firestore";
import {db} from "../lib/firebase";
import FireTrackIcon from "../components/FireTrackIcon";
import {AdminNotice,AdminStatus} from "../components/SuperAdminUI";
import {isWorkspaceActive} from "./superAdminSession";
import Korisnici from "./Korisnici";
import "./SuperAdmin.css";

export default function SuperAdminOrg(){
  const {orgId}=useParams();
  return <SuperAdminOrgDetail key={orgId} orgId={orgId}/>;
}
function SuperAdminOrgDetail({orgId}){
  const [org,setOrg]=useState(null),[ready,setReady]=useState(false),[error,setError]=useState("");
  useEffect(()=>{
    if(!orgId)return;
    return onSnapshot(doc(db,"orgs",orgId),{includeMetadataChanges:true},snap=>{
      if(snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
      setOrg(snap.exists()?snap.data():null);setReady(true);setError(snap.exists()?"":"Društvo nije pronađeno.");
    },()=>{setReady(true);setError("Podaci o društvu nisu dostupni.");});
  },[orgId]);
  return <div className="sa-page">
    <Link to="/superadmin" className="sa-back"><FireTrackIcon name="chevron" className="sa-back-arrow" size={16}/> Sva društva</Link>
    <header className="sa-heading"><div><h2>{org?.name||"DVD društvo"}</h2><p>Dodijeli prvog administratora ili upravljaj postojećim korisnicima.</p></div><div className="sa-actions">
      {org&&<AdminStatus active={isWorkspaceActive(org)}/>}
      {isWorkspaceActive(org)&&<Link className="sa-button sa-primary" to={"/app/"+encodeURIComponent(orgId)}><FireTrackIcon name="building"/>Ulaz u društvo</Link>}
    </div></header>
    {error?<AdminNotice error>{error}</AdminNotice>:!ready?<section className="sa-panel sa-empty">Učitavanje društva…</section>:org&&<>
      {org.status!=="deleting"&&!isWorkspaceActive(org)&&<AdminNotice>Društvo nije aktivno. Možeš urediti korisničke račune, ali za ulaz u radni prostor prvo aktiviraj društvo.</AdminNotice>}
      {org.status==="deleting"?<AdminNotice error>Društvo je zaključano za trajno brisanje. Vrati se na popis društava.</AdminNotice>:<Korisnici orgId={orgId} key={orgId} embedded/>}
    </>}
  </div>;
}
