// src/pages/Registracija.jsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createUserWithEmailAndPassword, signOut } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import "./Prijava.css";

function emailKey(email) {
  return email.trim().toLowerCase();
}

export default function Registracija() {
  const nav = useNavigate();

  const [email, setEmail] = useState("");
  const [lozinka, setLozinka] = useState("");
  const [loading, setLoading] = useState(false);
  const [greska, setGreska] = useState("");

  async function onSubmit(e) {
    e.preventDefault();
    setGreska("");
    setLoading(true);

    try {
      const em = emailKey(email);

      await createUserWithEmailAndPassword(auth, em, lozinka);

      const snap = await getDoc(doc(db, "userIndex", em));
      if (!snap.exists() || snap.data()?.active !== true) {
        await signOut(auth);
        setGreska("Nemaš pristup (nisi dodan u sustav). Javi se adminu.");
        return;
      }

      const { orgId } = snap.data();
      nav(`/app/${orgId}`, { replace: true });
    } catch (err) {
      console.error("[Auth] signUp error:", err);
      const code = err?.code;
      if (code === "auth/email-already-in-use")
        setGreska("Email već postoji. Probaj prijavu.");
      else if (code === "auth/weak-password")
        setGreska("Lozinka je preslaba.");
      else setGreska("Registracija nije uspjela.");
    } finally {
      setLoading(false);
    }
  }

  // ✅ Soft link stil (nije <button>)
  const softLinkStyle = {
    display: "inline-block",
    background: "transparent",
    border: "none",
    padding: "6px 10px",
    borderRadius: 8,
    color: "#4b5563",
    fontWeight: 600,
    fontSize: 14,
    cursor: "pointer",
    transition: "all 0.2s ease",
    userSelect: "none",
  };

  const hoverIn = (e) => {
    e.currentTarget.style.background = "#f3f4f6";
    e.currentTarget.style.color = "#111827";
  };

  const hoverOut = (e) => {
    e.currentTarget.style.background = "transparent";
    e.currentTarget.style.color = "#4b5563";
  };

  const onKeyActivate = (fn) => (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fn();
    }
  };

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-logoWrap">
          <img className="login-logo" src="/logo.png" alt="FireTrack" />
        </div>

        <h1 className="login-title">Registracija</h1>

        <form onSubmit={onSubmit} className="login-form">
          <div className="login-field">
            <span className="login-icon" aria-hidden="true">✉️</span>
            <input
              className="login-input"
              type="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>

          <div className="login-field">
            <span className="login-icon" aria-hidden="true">🔒</span>
            <input
              className="login-input"
              type="password"
              placeholder="Lozinka"
              value={lozinka}
              onChange={(e) => setLozinka(e.target.value)}
              autoComplete="new-password"
              required
            />
          </div>

          {greska ? <div className="login-error">{greska}</div> : null}

          <button className="login-btn" type="submit" disabled={loading}>
            {loading ? "Kreiram..." : "Kreiraj račun"}
          </button>

          {/* ✅ Link (nije button) */}
          <div
            className="login-foot"
            style={{ marginTop: 18, textAlign: "center" }}
          >
            <span
              role="button"
              tabIndex={0}
              onClick={() => nav("/prijava")}
              onKeyDown={onKeyActivate(() => nav("/prijava"))}
              style={softLinkStyle}
              onMouseEnter={hoverIn}
              onMouseLeave={hoverOut}
            >
              Imam račun → prijava
            </span>
          </div>
        </form>

        <div className="login-sub">FireTrack • interna aplikacija</div>
      </div>
    </div>
  );
}