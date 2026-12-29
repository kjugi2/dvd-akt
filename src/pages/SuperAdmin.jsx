import {ORG_TYPES,orgType} from "./orgMode.js";
import { useEffect, useState } from "react";
import { collection, addDoc, onSnapshot, serverTimestamp, doc, updateDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { Link } from "react-router-dom";
import FireTrackIcon from "../components/FireTrackIcon";
import { AdminStats, AdminStatus, AdminFilters, AdminNotice, AdminIdentity } from "../components/SuperAdminUI";
import { isOrgActive, filterRecords, recordCounts, mergeDeletionJobs, canStartDeletion } from "./superAdminUtils";
import DeleteOrgDialog from "../components/DeleteOrgDialog";
import useActiveOrg from "../hooks/useActiveOrg";
import "./SuperAdmin.css";

export default function SuperAdmin() {
  const {user}=useActiveOrg();
  const [deleteTarget,setDeleteTarget]=useState(null),[jobs,setJobs]=useState([]),[jobsReady,setJobsReady]=useState(false),[jobLoadError,setJobLoadError]=useState(false);
  const [name, setName] = useState("");
  const [type,setType]=useState("standard");
  const [orgs, setOrgs] = useState([]);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  useEffect(() => onSnapshot(collection(db, "orgs"), snap => {
    setOrgs(snap.docs.map(d => ({ ...d.data(), id: d.id })).sort((a,b) =>
      (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0)));
    setReady(true);
    setLoadError("");
  }, error => {
    console.error("[SuperAdmin] load failed:", error);
    setReady(false);
    setLoadError("Popis društava nije dostupan. Provjeri vezu ili pristup.");
  }), []);

  useEffect(()=>onSnapshot(collection(db,"orgDeletionJobs"),{includeMetadataChanges:true},snap=>{
    if(snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
    setJobs(snap.docs.map(d=>({...d.data(),id:d.id})));setJobsReady(true);setJobLoadError(false);
  },()=>{setJobsReady(false);setJobLoadError(true);}),[]);
  const merged=mergeDeletionJobs(orgs,jobs);
  const stats = recordCounts(merged);
  const rows = filterRecords(merged, search, status);

  async function createOrg(e) {
    e.preventDefault();
    if (busy) return;
    const trimmed = name.trim();
    if (!trimmed) return setMessage({ text: "Upiši naziv društva.", error: true });
    setBusy(true);
    setMessage(null);
    try {
      await addDoc(collection(db, "orgs"), { name: trimmed, orgType:type, status: "active", createdAt: serverTimestamp() });
      setName("");setType("standard");
      setMessage({text: "Društvo je kreirano."});
    } catch (error) {
      console.error("[SuperAdmin] create failed:", error);
      setMessage({text: "Kreiranje društva nije uspjelo.", error: true});
    } finally { setBusy(false); }
  }

  async function toggleOrg(org) {
    if (busy||org.status==="deleting") return;
    const active = isOrgActive(org);
    if (active && !window.confirm("Deaktivirati društvo "+org.name+"? Korisnici više neće imati pristup društvu dok ga ponovno ne aktiviraš.")) return;
    setBusy(true);
    setMessage(null);
    try {
      await updateDoc(doc(db, "orgs", org.id), {status: active ? "inactive" : "active"});
      setMessage({text: active ? "Društvo je deaktivirano." : "Društvo je aktivirano."});
    } catch (error) {
      console.error("[SuperAdmin] status failed:", error);
      setMessage({text: "Promjena statusa nije uspjela.", error: true});
    } finally { setBusy(false); }
  }

  return <div className="sa-page">
    <header className="sa-heading"><div><h2>DVD društva</h2><p>Kreiranje i upravljanje društvima u FireTracku.</p></div></header>
    <AdminStats counts={stats} ready={ready}/>
    <section className="sa-panel sa-create">
      <div className="sa-panel-head"><h3>Kreiraj novo društvo</h3></div>
      <form className="sa-create-form sa-create-mode" onSubmit={createOrg}>
        <label className="sa-field"><span>Naziv društva</span><input value={name} onChange={e=>setName(e.target.value)} placeholder="Npr. DVD Petrovsko" required disabled={busy}/></label>
        <label className="sa-field"><span>Vrsta društva</span><select value={type} onChange={e=>setType(e.target.value)} disabled={busy}>{Object.entries(ORG_TYPES).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
        <button className="sa-button sa-primary" type="submit" disabled={busy}><FireTrackIcon name="plus"/>{busy ? "Pričekaj…" : "Kreiraj društvo"}</button>
      </form>
    </section>
    {message && <AdminNotice error={message.error}>{message.text}</AdminNotice>}
    <section className="sa-panel">
      <div className="sa-panel-head"><h3>Popis društava</h3><span>{ready ? rows.length+" od "+merged.length+" društava" : ""}</span></div>
      <AdminFilters search={search} setSearch={setSearch} status={status} setStatus={setStatus}/>
      {jobLoadError&&<div className="sa-panel-message"><AdminNotice>Trajno brisanje još nije dostupno. Potrebna su nova sigurnosna pravila i Firebase funkcija.</AdminNotice></div>}
      {loadError ? <div className="sa-panel-message"><AdminNotice error>{loadError}</AdminNotice></div> : !ready ? <div className="sa-empty">Učitavanje društava…</div> : !rows.length ? <div className="sa-empty">{orgs.length ? "Nema rezultata pretrage." : "Još nema društava."}</div> :
        <div className="sa-list">
          {rows.map(org=><article className="sa-row sa-org-row" key={org.id}>
            {org.status==="deleting"?<AdminIdentity name={org.name||"Društvo"} detail={ORG_TYPES[orgType(org.orgType)]+" · ID: "+org.id}/>:<Link className="sa-org-link" to={"/superadmin/"+encodeURIComponent(org.id)}><AdminIdentity name={org.name || "Društvo bez naziva"} detail={ORG_TYPES[orgType(org.orgType)]+" · ID: "+org.id}/></Link>}
            {org.status==="deleting"?<span className="sa-status sa-red">{org.deletionJob?.state==="failed"?"Brisanje prekinuto":"Brisanje u tijeku"}</span>:<AdminStatus active={isOrgActive(org)}/>}
            <div className="sa-actions">
              {org.status!=="deleting"&&<>{isOrgActive(org)&&<Link className="sa-button sa-primary" to={"/app/"+encodeURIComponent(org.id)}><FireTrackIcon name="building"/>Ulaz u društvo</Link>}
              <Link className="sa-button" to={"/superadmin/"+encodeURIComponent(org.id)}><FireTrackIcon name="users"/>Korisnici<FireTrackIcon name="chevron" size={14}/></Link>
              <button type="button" className={"sa-button "+(isOrgActive(org)?"sa-danger":"sa-activate")} disabled={busy} onClick={()=>toggleOrg(org)}>{isOrgActive(org)?"Deaktiviraj":"Aktiviraj"}</button></>}
              {!isOrgActive(org)&&<button type="button" className="sa-button sa-danger" disabled={busy||!jobsReady||!canStartDeletion(org)} onClick={()=>setDeleteTarget(org)}><FireTrackIcon name="warning" size={15}/>{org.status==="deleting"?"Nastavi brisanje":"Obriši društvo"}</button>}
            </div>
          </article>)}
        </div>}
    </section>
    {deleteTarget&&<DeleteOrgDialog org={deleteTarget} user={user} onClose={()=>setDeleteTarget(null)} onDeleted={org=>{setDeleteTarget(null);setMessage({text:org.name+" – društvo je trajno obrisano."});}}/>}
  </div>;
}
