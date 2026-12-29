import {ORG_TYPES,orgType} from "./orgMode.js";
import {useEffect,useState} from "react";
import {Link,useParams} from "react-router-dom";
import {doc,onSnapshot,runTransaction} from "firebase/firestore";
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
  const [saving,setSaving]=useState(false),[message,setMessage]=useState(null);
  async function changeType(type){
    if(saving||!org||type===orgType(org.orgType))return;
    if(!window.confirm("Promijeniti vrstu društva u „"+ORG_TYPES[type]+"“? Postojeći podaci se ne brišu. U načinu za podmladak operativne evidencije i stari događaji drugih vrsta neće biti dostupni."))return;
    setSaving(true);setMessage(null);
    try{const ref=doc(db,"orgs",orgId);await runTransaction(db,async tx=>{const s=await tx.get(ref);if(!s.exists()||s.data().status==="deleting"||orgType(s.data().orgType)!==orgType(org.orgType))throw Error("Društvo je izmijenjeno. Osvježi prikaz.");tx.update(ref,{orgType:type});});setMessage({text:"Vrsta društva je spremljena."});}
    catch(e){setMessage({error:true,text:e.message||"Spremanje nije uspjelo."});}finally{setSaving(false);}
  }
  return <div className="sa-page">
    <Link to="/superadmin" className="sa-back"><FireTrackIcon name="chevron" className="sa-back-arrow" size={16}/> Sva društva</Link>
    <header className="sa-heading"><div><h2>{org?.name||"DVD društvo"}</h2><p>Dodijeli prvog administratora ili upravljaj postojećim korisnicima.</p></div><div className="sa-actions">
      {org&&<AdminStatus active={isWorkspaceActive(org)}/>}
      {isWorkspaceActive(org)&&<Link className="sa-button sa-primary" to={"/app/"+encodeURIComponent(orgId)}><FireTrackIcon name="building"/>Ulaz u društvo</Link>}
    </div></header>
    {error?<AdminNotice error>{error}</AdminNotice>:!ready?<section className="sa-panel sa-empty">Učitavanje društva…</section>:org&&<>
      {org.status!=="deleting"&&!isWorkspaceActive(org)&&<AdminNotice>Društvo nije aktivno. Možeš urediti korisničke račune, ali za ulaz u radni prostor prvo aktiviraj društvo.</AdminNotice>}
      {org.status==="deleting"?<AdminNotice error>Društvo je zaključano za trajno brisanje. Vrati se na popis društava.</AdminNotice>:<>
        <section className="sa-panel sa-create"><div className="sa-panel-head"><h3>Vrsta društva</h3></div><div className="sa-create-form"><label className="sa-field"><span>Način rada</span><select value={orgType(org.orgType)} disabled={saving} onChange={e=>void changeType(e.target.value)}>{Object.entries(ORG_TYPES).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label><p>{orgType(org.orgType)==="youth"?"Samo članstvo, mentori i aktivnosti podmlatka i mladeži.":"Svi standardni moduli FireTracka."}</p></div></section>
        {message&&<AdminNotice error={message.error}>{message.text}</AdminNotice>}<Korisnici orgId={orgId} key={orgId+":"+orgType(org.orgType)} orgType={orgType(org.orgType)} embedded/></>}
    </>}
  </div>;
}
