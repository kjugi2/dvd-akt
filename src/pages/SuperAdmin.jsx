import { useEffect, useState } from "react";
import { collection, addDoc, onSnapshot, serverTimestamp, doc, updateDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { Link } from "react-router-dom";
import FireTrackIcon from "../components/FireTrackIcon";
import { AdminStats, AdminStatus, AdminFilters, AdminNotice, AdminIdentity } from "../components/SuperAdminUI";
import { isOrgActive, filterRecords, recordCounts } from "./superAdminUtils";
import "./SuperAdmin.css";

export default function SuperAdmin() {
  const [name, setName] = useState("");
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

  const stats = recordCounts(orgs);
  const rows = filterRecords(orgs, search, status);

  async function createOrg(e) {
    e.preventDefault();
    if (busy) return;
    const trimmed = name.trim();
    if (!trimmed) return setMessage({ text: "Upiši naziv društva.", error: true });
    setBusy(true);
    setMessage(null);
    try {
      await addDoc(collection(db, "orgs"), { name: trimmed, status: "active", createdAt: serverTimestamp() });
      setName("");
      setMessage({text: "Društvo je kreirano."});
    } catch (error) {
      console.error("[SuperAdmin] create failed:", error);
      setMessage({text: "Kreiranje društva nije uspjelo.", error: true});
    } finally { setBusy(false); }
  }

  async function toggleOrg(org) {
    if (busy) return;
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
      <form className="sa-create-form" onSubmit={createOrg}>
        <label className="sa-field"><span>Naziv društva</span><input value={name} onChange={e=>setName(e.target.value)} placeholder="Npr. DVD Petrovsko" required disabled={busy}/></label>
        <button className="sa-button sa-primary" type="submit" disabled={busy}><FireTrackIcon name="plus"/>{busy ? "Pričekaj…" : "Kreiraj društvo"}</button>
      </form>
    </section>
    {message && <AdminNotice error={message.error}>{message.text}</AdminNotice>}
    <section className="sa-panel">
      <div className="sa-panel-head"><h3>Popis društava</h3><span>{ready ? rows.length+" od "+orgs.length+" društava" : ""}</span></div>
      <AdminFilters search={search} setSearch={setSearch} status={status} setStatus={setStatus}/>
      {loadError ? <div className="sa-panel-message"><AdminNotice error>{loadError}</AdminNotice></div> : !ready ? <div className="sa-empty">Učitavanje društava…</div> : !rows.length ? <div className="sa-empty">{orgs.length ? "Nema rezultata pretrage." : "Još nema društava."}</div> :
        <div className="sa-list">
          {rows.map(org=><article className="sa-row sa-org-row" key={org.id}>
            <Link className="sa-org-link" to={"/superadmin/"+encodeURIComponent(org.id)}><AdminIdentity name={org.name || "Društvo bez naziva"} detail={"ID: "+org.id}/></Link>
            <AdminStatus active={isOrgActive(org)}/>
            <div className="sa-actions">
              {isOrgActive(org)&&<Link className="sa-button sa-primary" to={"/app/"+encodeURIComponent(org.id)}><FireTrackIcon name="building"/>Ulaz u društvo</Link>}
              <Link className="sa-button" to={"/superadmin/"+encodeURIComponent(org.id)}><FireTrackIcon name="users"/>Korisnici<FireTrackIcon name="chevron" size={14}/></Link>
              <button type="button" className={"sa-button "+(isOrgActive(org)?"sa-danger":"sa-activate")} disabled={busy} onClick={()=>toggleOrg(org)}>{isOrgActive(org)?"Deaktiviraj":"Aktiviraj"}</button>
            </div>
          </article>)}
        </div>}
    </section>
  </div>;
}
