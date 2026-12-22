// src/pages/Registracija.jsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createUserWithEmailAndPassword, sendEmailVerification, signOut } from "firebase/auth";
import { auth } from "../lib/firebase";
import "./prijava.css";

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

      const cred = await createUserWithEmailAndPassword(auth, em, lozinka);
      let message;
      try {
        await sendEmailVerification(cred.user);
        message = "Račun je kreiran. Potvrdi e-mail preko primljene poveznice pa se prijavi. Pristup DVD-u mora odobriti administrator društva ili SuperAdmin.";
      } catch (verificationError) {
        console.error("[Auth] verification failed:", verificationError?.code);
        message = "Račun je kreiran, ali potvrda nije poslana. Prijavi se kako bi ponovno zatražio potvrdu.";
      }
      await signOut(auth);
      nav("/prijava", { replace: true, state: { message } });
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
        <p className="login-info">Registriraj se adresom e-maila kojoj je administrator dodijelio pristup. Nakon potvrde e-maila prijavi se u FireTrack.</p>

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