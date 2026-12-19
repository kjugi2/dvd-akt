// src/pages/SuperAdmin.jsx
import { useEffect, useMemo, useState } from "react";
import {
  collection,
  addDoc,
  onSnapshot,
  serverTimestamp,
  doc,
  updateDoc,
} from "firebase/firestore";
import { db } from "../lib/firebase";
import { useNavigate } from "react-router-dom";
import { getAuth, signOut } from "firebase/auth";

import "./SuperAdmin.css";

export default function SuperAdmin() {
  const nav = useNavigate();
  const [name, setName] = useState("");
  const [orgs, setOrgs] = useState([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    const ref = collection(db, "orgs");
    const unsub = onSnapshot(ref, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => {
        const ta = a?.createdAt?.seconds ?? 0;
        const tb = b?.createdAt?.seconds ?? 0;
        return tb - ta;
      });
      setOrgs(list);
    });

    return () => unsub();
  }, []);

  const stats = useMemo(() => {
    const total = orgs.length;
    const active = orgs.filter((o) => (o.status ?? "active") !== "inactive").length;
    const inactive = total - active;
    return { total, active, inactive };
  }, [orgs]);

  async function createOrg(e) {
    e.preventDefault();
    setMsg("");

    const n = name.trim();
    if (!n) {
      setMsg("Upiši naziv društva.");
      return;
    }

    setBusy(true);
    try {
      await addDoc(collection(db, "orgs"), {
        name: n,
        status: "active",
        createdAt: serverTimestamp(),
      });
      setName("");
      setMsg("✅ Društvo kreirano.");
    } catch (err) {
      console.error(err);
      setMsg("❌ Greška kod kreiranja.");
    } finally {
      setBusy(false);
    }
  }

  async function deactivateOrg(orgId) {
    await updateDoc(doc(db, "orgs", orgId), { status: "inactive" });
  }

  async function activateOrg(orgId) {
    await updateDoc(doc(db, "orgs", orgId), { status: "active" });
  }

  async function doLogout() {
    await signOut(getAuth());
    nav("/prijava");
  }

  const redBtnStyle = {
    background: "#b91c1c",
    color: "#fff",
    border: "none",
    borderRadius: 10,
    padding: "9px 14px",
    fontWeight: 600,
    cursor: "pointer",
    transition: "all .15s ease",
  };

  const redHoverIn = (e) => {
    e.currentTarget.style.background = "#991b1b";
  };

  const redHoverOut = (e) => {
    e.currentTarget.style.background = "#b91c1c";
  };

  return (
    <div className="sa-page">
      <div className="sa-wrap">
        <div className="sa-topbar">
          <div className="sa-title">
            <h1>Superadmin</h1>
            <p>Kreiranje i upravljanje DVD društvima</p>
          </div>

          <div className="sa-actions">
            <span className="sa-pill">Ukupno: <b>{stats.total}</b></span>
            <span className="sa-pill">Aktivno: <b>{stats.active}</b></span>
            <span className="sa-pill">Neaktivno: <b>{stats.inactive}</b></span>

            {/* 🔴 Odjava sada stvarno crvena */}
            <button
              onClick={doLogout}
              type="button"
              style={redBtnStyle}
              onMouseEnter={redHoverIn}
              onMouseLeave={redHoverOut}
            >
              Odjava
            </button>
          </div>
        </div>

        <div className="sa-card">
          <div className="sa-cardhead">
            <h3>Kreiraj novo društvo</h3>
          </div>

          <form onSubmit={createOrg} className="sa-form">
            <input
              className="sa-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Naziv društva"
              disabled={busy}
            />
            <button className="sa-btn" disabled={busy}>
              {busy ? "Kreiram..." : "Kreiraj"}
            </button>
          </form>

          {msg && <div className="sa-msg">{msg}</div>}
        </div>

        <div className="sa-card">
          <div className="sa-cardhead">
            <h3>Popis društava</h3>
          </div>

          <div className="sa-list">
            {orgs.map((o) => {
              const isInactive = (o.status ?? "active") === "inactive";

              return (
                <div className="sa-row" key={o.id}>
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => nav(`/superadmin/${o.id}`)}
                    style={{
                      background: "#ffffff",
                      border: "1px solid #e5e7eb",
                      borderRadius: 12,
                      padding: "14px 16px",
                      width: "100%",
                      cursor: "pointer",
                      transition: "all .15s ease",
                    }}
                  >
                    <div className="sa-orgname">
                      <span
                        className="sa-dot"
                        style={{
                          background: isInactive ? "#b3261e" : "#128e16",
                        }}
                      />
                      {o.name}
                    </div>
                    <div className="sa-meta">
                      status: {o.status ?? "active"} • id: {o.id}
                    </div>
                  </div>

                  <div className="sa-right">
                    {!isInactive ? (
                      <button
                        onClick={() => deactivateOrg(o.id)}
                        type="button"
                        style={redBtnStyle}
                        onMouseEnter={redHoverIn}
                        onMouseLeave={redHoverOut}
                      >
                        Deaktiviraj
                      </button>
                    ) : (
                      <button
                        className="sa-btn secondary"
                        onClick={() => activateOrg(o.id)}
                        type="button"
                      >
                        Aktiviraj
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {orgs.length === 0 && (
              <div className="sa-empty">Nema društava još.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}