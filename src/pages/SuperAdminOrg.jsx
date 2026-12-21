// src/pages/SuperAdminOrg.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  orderBy,
} from "firebase/firestore";
import { db } from "../lib/firebase";

import FireTrackIcon from "../components/FireTrackIcon";
import { AdminStats, AdminStatus, AdminFilters, AdminNotice, AdminIdentity } from "../components/SuperAdminUI";
import { isOrgActive, isUserActive, roleLabel, filterRecords, recordCounts } from "./superAdminUtils";
import "./SuperAdmin.css";

function emailKey(email) {
  return String(email || "").trim().toLowerCase();
}

function safeDocIdFromEmail(email) {
  // Firestore docId ne smije imati "/" – za svaki slučaj zamijeni
  return emailKey(email).replaceAll("/", "_");
}

export default function SuperAdminOrg() {
  const { orgId } = useParams();
  // Reset form and subscription state when a different society is opened.
  return <SuperAdminOrgDetail key={orgId} orgId={orgId}/>;
}

function SuperAdminOrgDetail({ orgId }) {
  const [org, setOrg] = useState(null);
  const [members, setMembers] = useState([]);
  const [msg, setMsg] = useState("");
  const [orgReady, setOrgReady] = useState(false);
  const [membersReady, setMembersReady] = useState(false);
  const [orgError, setOrgError] = useState("");
  const [membersError, setMembersError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("admin");
  const [busy, setBusy] = useState(false);

  // edit state
  const [editId, setEditId] = useState(null); // docId (stari)
  const [editFullName, setEditFullName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const editPanel = useRef(null);
  useEffect(()=>{
    if (editId) editPanel.current?.focus();
  }, [editId]);

  const membersRef = useMemo(() => {
    if (!orgId) return null;
    return query(collection(db, "orgs", orgId, "members"), orderBy("createdAt", "desc"));
  }, [orgId]);

  useEffect(() => {
    if (!orgId) {
      setOrgError("Društvo nije odabrano.");
      return;
    }
    let live = true;
    getDoc(doc(db, "orgs", orgId)).then(snap => {
      if (!live) return;
      if (!snap.exists()) setOrgError("Društvo nije pronađeno.");
      else setOrg({ ...snap.data(), id: snap.id });
      setOrgReady(true);
    }).catch(error => {
      if (!live) return;
      console.error("[SuperAdminOrg] get org failed:", error);
      setOrgError("Podaci o društvu nisu dostupni.");
    });
    return () => { live = false; };
  }, [orgId]);

  useEffect(() => {
    if (!membersRef) return;
    return onSnapshot(membersRef, snap => {
      setMembers(snap.docs.map(d => ({ ...d.data(), id: d.id })));
      setMembersReady(true);
      setMembersError("");
    }, error => {
      console.error("[SuperAdminOrg] members onSnapshot error:", error);
      setMembersReady(false);
      setMembersError("Popis korisnika nije dostupan.");
    });
  }, [membersRef]);

  async function addMember(e) {
    e.preventDefault();
    if (busy || !orgReady || !membersReady || !org) return;
    setMsg("");

    if (!orgId) {
      setMsg("Greška: nema orgId u URL-u.");
      return;
    }

    const n = String(fullName || "").trim();
    const em = emailKey(email);

    if (!n) return setMsg("Upiši ime i prezime.");
    if (!em) return setMsg("Upiši email (to je login).");

    setBusy(true);
    try {
      const memberDocId = safeDocIdFromEmail(em);

      // 1) član unutar DVD-a
      await setDoc(doc(db, "orgs", orgId, "members", memberDocId), {
        fullName: n,
        email: em,
        role, // "admin" | "member"
        active: true,
        createdAt: serverTimestamp(),
      });

      // 2) index (globalno): docId siguran
      await setDoc(doc(db, "userIndex", memberDocId), {
        orgId,
        role,
        active: true,
        fullName: n,
        email: em,
        updatedAt: serverTimestamp(),
      });

      setFullName("");
      setEmail("");
      setRole("admin");
      setMsg("Korisnik je dodan. S ovom e-mail adresom može dovršiti registraciju računa.");
    } catch (err) {
      console.error("[SuperAdminOrg] addMember failed:", err);
      setMsg(`❌ Ne mogu dodati člana: ${err?.code || err?.message}`);
    } finally {
      setBusy(false);
    }
  }

  function startEdit(m) {
    setMsg("");
    setEditId(m.id);
    setEditFullName(m.fullName || "");
    setEditEmail(m.email || "");
  }

  function cancelEdit() {
    setEditId(null);
    setEditFullName("");
    setEditEmail("");
  }

  async function saveEdit(m) {
    if (!orgId || busy || !membersReady) return;

    const newName = String(editFullName || "").trim();
    const newEmail = emailKey(editEmail);

    if (!newName) return setMsg("Upiši ime i prezime.");
    if (!newEmail) return setMsg("Upiši email.");

    const oldEmail = emailKey(m.email);
    const oldId = safeDocIdFromEmail(oldEmail);
    const newId = safeDocIdFromEmail(newEmail);

    setBusy(true);
    setMsg("");

    try {
      // 1) ako se email NIJE promijenio -> samo update na oba mjesta
      if (newId === oldId) {
        await updateDoc(doc(db, "orgs", orgId, "members", oldId), {
          fullName: newName,
          email: newEmail,
        });

        await updateDoc(doc(db, "userIndex", oldId), {
          fullName: newName,
          email: newEmail,
          updatedAt: serverTimestamp(),
        });

        setMsg("Podaci korisnika su spremljeni.");
        cancelEdit();
        return;
      }

      // 2) ako se email promijenio -> premještamo dokumente (create new + delete old)
      const existsMember = await getDoc(doc(db, "orgs", orgId, "members", newId));
      if (existsMember.exists()) {
        setMsg("❌ Već postoji član s tim emailom u ovom DVD-u.");
        return;
      }

      const existsIndex = await getDoc(doc(db, "userIndex", newId));
      if (existsIndex.exists()) {
        setMsg("❌ Ta e-mail adresa već je povezana s drugim korisnikom.");
        return;
      }

      const nextMember = {
        ...(m || {}),
        fullName: newName,
        email: newEmail,
      };
      if (!nextMember.createdAt) nextMember.createdAt = serverTimestamp();

      await setDoc(doc(db, "orgs", orgId, "members", newId), nextMember);

      await setDoc(doc(db, "userIndex", newId), {
        orgId,
        role: m.role || "member",
        active: m.active ?? true,
        fullName: newName,
        email: newEmail,
        updatedAt: serverTimestamp(),
      });

      await deleteDoc(doc(db, "orgs", orgId, "members", oldId));
      await deleteDoc(doc(db, "userIndex", oldId));

      setMsg("Podaci korisnika su spremljeni; e-mail adresa je promijenjena.");
      cancelEdit();
    } catch (err) {
      console.error("[SuperAdminOrg] saveEdit failed:", err);
      setMsg(`❌ Ne mogu spremiti: ${err?.code || err?.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function deleteMember(m) {
    if (!orgId || busy || !membersReady) return;
    if (!window.confirm("Ukloniti korisnika "+(m.fullName || m.email)+" iz ovog društva? Izgubit će pristup društvu.")) return;

    const em = emailKey(m.email);
    const id = safeDocIdFromEmail(em);

    setBusy(true);
    setMsg("");
    try {
      await deleteDoc(doc(db, "orgs", orgId, "members", id));
      await deleteDoc(doc(db, "userIndex", id));

      if (editId === id) cancelEdit();
      setMsg("Korisnik je uklonjen iz društva.");
    } catch (err) {
      console.error("[SuperAdminOrg] deleteMember failed:", err);
      setMsg(`❌ Ne mogu obrisati: ${err?.code || err?.message}`);
    } finally {
      setBusy(false);
    }
  }

  const counts = recordCounts(members, "user");
  const rows = filterRecords(members, search, status, "user");
  const editingMember = members.find(m=>m.id===editId);
  const msgError = /^(❌|Greška|Upiši|Ne mogu)/.test(msg);

  return <div className="sa-page">
    <Link to="/superadmin" className="sa-back"><FireTrackIcon name="chevron" className="sa-back-arrow" size={16}/> Sva društva</Link>
    <header className="sa-heading">
      <div><h2>{org?.name || "DVD društvo"}</h2><p>Upravljanje korisničkim računima i pristupom društvu.</p></div>
      {org && <AdminStatus active={isOrgActive(org)}/>}
    </header>
    {orgError ? <AdminNotice error>{orgError}</AdminNotice> : !orgReady ? <section className="sa-panel sa-empty">Učitavanje društva…</section> : <>
      <AdminStats counts={counts} kind="user" ready={membersReady}/>
      <section className="sa-panel sa-create">
        <div className="sa-panel-head"><h3>Dodaj korisnika</h3></div>
        <form className="sa-user-form" onSubmit={addMember}>
          <label className="sa-field"><span>Ime i prezime</span><input value={fullName} onChange={e=>setFullName(e.target.value)} placeholder="Ime i prezime" required disabled={busy}/></label>
          <label className="sa-field"><span>E-mail za prijavu</span><input type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="ime@primjer.hr" required disabled={busy}/></label>
          <label className="sa-field"><span>Uloga</span><select value={role} onChange={e=>setRole(e.target.value)} disabled={busy}><option value="admin">Administrator</option><option value="member">Član</option></select></label>
          <button type="submit" className="sa-button sa-primary" disabled={busy || !membersReady}><FireTrackIcon name="plus"/>{busy ? "Pričekaj…" : "Dodaj korisnika"}</button>
        </form>
        <p className="sa-help">Nakon dodavanja korisnik može registrirati račun s upisanom e-mail adresom.</p>
      </section>
      {msg && <AdminNotice error={msgError}>{msg}</AdminNotice>}
      {editingMember && <section className="sa-panel sa-create" ref={editPanel} tabIndex={-1} aria-label="Uredi korisnika">
        <div className="sa-panel-head"><h3>Uredi korisnika</h3><span>{editingMember.email}</span></div>
        <form className="sa-edit-form" onSubmit={e=>{e.preventDefault();saveEdit(editingMember);}}>
          <label className="sa-field"><span>Ime i prezime</span><input value={editFullName} onChange={e=>setEditFullName(e.target.value)} required disabled={busy}/></label>
          <label className="sa-field"><span>E-mail za prijavu</span><input type="email" value={editEmail} onChange={e=>setEditEmail(e.target.value)} required disabled={busy}/></label>
          <div className="sa-actions"><button type="button" className="sa-button" onClick={cancelEdit} disabled={busy}>Odustani</button><button type="submit" className="sa-button sa-primary" disabled={busy || !membersReady}>Spremi</button></div>
        </form>
        <p className="sa-help">Ovdje se uređuju podaci pristupa društvu, ne lozinka ili e-mail postojećeg Firebase računa.</p>
      </section>}
      <section className="sa-panel">
        <div className="sa-panel-head"><h3>Korisnici društva</h3><span>{membersReady ? rows.length+" od "+members.length+" korisnika" : ""}</span></div>
        <AdminFilters search={search} setSearch={setSearch} status={status} setStatus={setStatus} user/>
        {membersError ? <div className="sa-panel-message"><AdminNotice error>{membersError}</AdminNotice></div> : !membersReady ? <div className="sa-empty">Učitavanje korisnika…</div> : !rows.length ? <div className="sa-empty">{members.length ? "Nema rezultata pretrage." : "Još nema korisnika u društvu."}</div> :
          <div className="sa-list">{rows.map(member=><article className="sa-row sa-user-row" key={member.id}>
            <AdminIdentity name={member.fullName || "Bez imena"} detail={member.email || member.id} icon="users"/>
            <span className={"sa-role "+(member.role==="admin"?"sa-role-admin":"")}>{roleLabel(member.role)}</span>
            <AdminStatus active={isUserActive(member)} user/>
            <div className="sa-actions">
              <button type="button" className="sa-button" onClick={()=>startEdit(member)} disabled={busy || editId===member.id}>Uredi</button>
              <button type="button" className="sa-button sa-danger" onClick={()=>deleteMember(member)} disabled={busy}>Obriši</button>
            </div>
          </article>)}</div>}
      </section>
    </>}
  </div>;
}
