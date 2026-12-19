// src/pages/SuperAdminOrg.jsx
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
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

import "./SuperAdmin.css";

function emailKey(email) {
  return String(email || "").trim().toLowerCase();
}

function safeDocIdFromEmail(email) {
  // Firestore docId ne smije imati "/" – za svaki slučaj zamijeni
  return emailKey(email).replaceAll("/", "_");
}

/** Soft, modern button (JSX-only styling, bez diranja CSS-a) */
function SoftBtn({
  children,
  onClick,
  type = "button",
  disabled,
  variant = "neutral", // neutral | danger
  title,
}) {
  const base = {
    background: "transparent",
    border: "1px solid #e5e7eb",
    boxShadow: "none",
    padding: "8px 12px",
    borderRadius: 10,
    color: "#374151",
    fontWeight: 600,
    fontSize: 14,
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.6 : 1,
    transition: "all .18s ease",
    userSelect: "none",
  };

  const danger = {
    ...base,
    border: "1px solid #fecaca",
    color: "#b91c1c",
  };

  const style = variant === "danger" ? danger : base;

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      style={style}
      onMouseEnter={(e) => {
        if (disabled) return;
        if (variant === "danger") {
          e.currentTarget.style.background = "#fef2f2";
          e.currentTarget.style.borderColor = "#fca5a5";
        } else {
          e.currentTarget.style.background = "#f3f4f6";
          e.currentTarget.style.borderColor = "#d1d5db";
        }
      }}
      onMouseLeave={(e) => {
        if (variant === "danger") {
          e.currentTarget.style.background = "transparent";
          e.currentTarget.style.borderColor = "#fecaca";
        } else {
          e.currentTarget.style.background = "transparent";
          e.currentTarget.style.borderColor = "#e5e7eb";
        }
      }}
    >
      {children}
    </button>
  );
}

export default function SuperAdminOrg() {
  const nav = useNavigate();
  const { orgId } = useParams();

  const [org, setOrg] = useState(null);
  const [members, setMembers] = useState([]);
  const [msg, setMsg] = useState("");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("admin");
  const [busy, setBusy] = useState(false);

  // edit state
  const [editId, setEditId] = useState(null); // docId (stari)
  const [editFullName, setEditFullName] = useState("");
  const [editEmail, setEditEmail] = useState("");

  const membersRef = useMemo(() => {
    if (!orgId) return null;
    return query(collection(db, "orgs", orgId, "members"), orderBy("createdAt", "desc"));
  }, [orgId]);

  useEffect(() => {
    if (!orgId) {
      setOrg(null);
      setMsg("Greška: nema orgId u URL-u.");
      return;
    }

    (async () => {
      try {
        const snap = await getDoc(doc(db, "orgs", orgId));
        setOrg(snap.exists() ? { id: snap.id, ...snap.data() } : null);
        setMsg("");
      } catch (e) {
        console.error("[SuperAdminOrg] get org failed:", e);
        setMsg(`Greška: ${e?.code || e?.message}`);
      }
    })();
  }, [orgId]);

  useEffect(() => {
    if (!membersRef) return;

    const unsub = onSnapshot(
      membersRef,
      (snap) => setMembers(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (e) => {
        console.error("[SuperAdminOrg] members onSnapshot error:", e);
        setMsg(`Greška pri učitavanju članova: ${e?.code || e?.message}`);
      }
    );

    return () => unsub();
  }, [membersRef]);

  async function addMember(e) {
    e.preventDefault();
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
      setMsg("✅ Član dodan + userIndex upisan. Sad korisnik može napraviti račun na /registracija.");
    } catch (err) {
      console.error("[SuperAdminOrg] addMember failed:", err);
      setMsg(`❌ Ne mogu dodati člana: ${err?.code || err?.message}`);
      alert("Dodavanje nije uspjelo. Pogledaj Console (F12).");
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
    if (!orgId) return;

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

        setMsg("✅ Ažurirano.");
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
        setMsg("❌ Taj email već postoji u userIndex (netko drugi).");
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

      setMsg("✅ Ažurirano (email promijenjen).");
      cancelEdit();
    } catch (err) {
      console.error("[SuperAdminOrg] saveEdit failed:", err);
      setMsg(`❌ Ne mogu spremiti: ${err?.code || err?.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function deleteMember(m) {
    if (!orgId) return;
    if (!window.confirm("Obrisati ovog člana?")) return;

    const em = emailKey(m.email);
    const id = safeDocIdFromEmail(em);

    setBusy(true);
    setMsg("");
    try {
      await deleteDoc(doc(db, "orgs", orgId, "members", id));
      await deleteDoc(doc(db, "userIndex", id));

      if (editId === id) cancelEdit();
      setMsg("🗑️ Član obrisan.");
    } catch (err) {
      console.error("[SuperAdminOrg] deleteMember failed:", err);
      setMsg(`❌ Ne mogu obrisati: ${err?.code || err?.message}`);
    } finally {
      setBusy(false);
    }
  }

  if (!orgId) {
    return (
      <div className="sa-page">
        <div className="sa-wrap">
          <div className="sa-topbar">
            <div className="sa-title">
              <h1>Superadmin – društvo</h1>
              <p>Nema orgId u URL-u. Otvori društvo kroz /superadmin.</p>
            </div>

            <div className="sa-actions">
              <SoftBtn onClick={() => nav("/superadmin")}>← Natrag</SoftBtn>
            </div>
          </div>

          {msg ? <div className="sa-msg">{msg}</div> : null}
        </div>
      </div>
    );
  }

  return (
    <div className="sa-page">
      <div className="sa-wrap">
        <div className="sa-topbar">
          <div className="sa-title">
            <h1>{org ? org.name : "Društvo"}</h1>
            <p>Dodaj člana (email je login). Automatski se upisuje i userIndex.</p>
          </div>

          <div className="sa-actions">
            <SoftBtn onClick={() => nav("/superadmin")}>← Natrag</SoftBtn>
          </div>
        </div>

        <div className="sa-card">
          <div className="sa-cardhead">
            <h3>Dodaj člana</h3>
          </div>

          <form onSubmit={addMember} className="sa-form sa-form-3">
            <input
              className="sa-input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ime i prezime (npr. Ivan Horvat)"
              disabled={busy}
            />
            <input
              className="sa-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email (login) npr. ivan@gmail.com"
              disabled={busy}
            />
            <select
              className="sa-input"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              disabled={busy}
            >
              <option value="admin">admin</option>
              <option value="member">member</option>
            </select>

            <div className="sa-form-actions">
              <button className="sa-btn" type="submit" disabled={busy}>
                {busy ? "Spremam..." : "Dodaj člana"}
              </button>
            </div>
          </form>

          {msg ? <div className="sa-msg">{msg}</div> : null}
        </div>

        <div className="sa-card">
          <div className="sa-cardhead">
            <h3>Članovi</h3>
            <span className="sa-pill">
              Ukupno: <b>{members.length}</b>
            </span>
          </div>

          <div className="sa-list">
            {members.map((m) => {
              const isEditing = editId === m.id;

              return (
                <div className="sa-row" key={m.id}>
                  <div className="sa-orgbtn" style={{ cursor: "default" }}>
                    <div className="sa-orgname">
                      <span
                        className="sa-dot"
                        style={{ background: m.active ? "#128e16" : "#b3261e" }}
                      />
                      {isEditing ? (
                        <input
                          className="sa-input"
                          value={editFullName}
                          onChange={(e) => setEditFullName(e.target.value)}
                          placeholder="Ime i prezime"
                          disabled={busy}
                          style={{ maxWidth: 360 }}
                        />
                      ) : (
                        m.fullName || "(bez imena)"
                      )}
                    </div>

                    <div className="sa-meta">
                      {isEditing ? (
                        <input
                          className="sa-input"
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                          placeholder="Email"
                          disabled={busy}
                          style={{ maxWidth: 360 }}
                        />
                      ) : (
                        <>
                          {m.email} • role: {m.role} • active: {String(m.active)}
                        </>
                      )}
                    </div>
                  </div>

                  <div className="sa-right" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="sa-meta">id: {m.id}</span>

                    {isEditing ? (
                      <>
                        <button
                          className="sa-btn"
                          onClick={() => saveEdit(m)}
                          disabled={busy}
                          type="button"
                        >
                          Spremi
                        </button>
                        <SoftBtn onClick={cancelEdit} disabled={busy}>
                          Odustani
                        </SoftBtn>
                      </>
                    ) : (
                      <>
                        <SoftBtn onClick={() => startEdit(m)} disabled={busy}>
                          Uredi
                        </SoftBtn>
                        <SoftBtn onClick={() => deleteMember(m)} disabled={busy} variant="danger">
                          Obriši
                        </SoftBtn>
                      </>
                    )}
                  </div>
                </div>
              );
            })}

            {members.length === 0 ? <div className="sa-empty">Nema članova još.</div> : null}
          </div>
        </div>
      </div>
    </div>
  );
}