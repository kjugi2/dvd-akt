// src/pages/Prijava.jsx
import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  signOut,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import "./prijava.css";

const SUPERADMIN_UID = import.meta.env.VITE_SUPERADMIN_UID;

export default function Prijava() {
  const nav = useNavigate();
  const loc = useLocation();

  const [email, setEmail] = useState("");
  const [lozinka, setLozinka] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [greska, setGreska] = useState("");
  const [info, setInfo] = useState(loc.state?.message || "");

  function humanizeAuthError(code) {
    switch (code) {
      case "auth/invalid-email":
        return "Email nije ispravan.";
      case "auth/user-not-found":
      case "auth/invalid-credential":
      case "auth/wrong-password":
        return "Pogrešan email ili lozinka.";
      case "auth/too-many-requests":
        return "Previše pokušaja. Probaj kasnije.";
      default:
        return "Prijava nije uspjela. Pokušaj ponovno.";
    }
  }

  async function onSubmit(e) {
    e.preventDefault();
    setGreska("");
    setInfo("");
    setLoading(true);

    try {
      const em = email.trim().toLowerCase();

      const cred = await signInWithEmailAndPassword(auth, em, lozinka);
      const uid = cred?.user?.uid;

      if (SUPERADMIN_UID && uid === SUPERADMIN_UID) {
        const from=loc.state?.from;
        nav(typeof from==="string"&&/^\/app\/[a-zA-Z0-9_-]+\/(popis-opreme|qr-oprema)\?/.test(from)?from:"/superadmin", { replace: true });
        return;
      }

      // Ulogirani račun nije dovoljan: vlasništvo e-maila mora biti potvrđeno.
      if (!cred.user.emailVerified) {
        try {
          await sendEmailVerification(cred.user);
          setInfo("Poslana je poveznica za potvrdu e-maila. Otvori je pa se ponovno prijavi.");
        } catch (verificationError) {
          console.error("[Auth] verification failed:", verificationError?.code);
          setInfo("E-mail još nije potvrđen. Provjeri ranije primljenu poruku ili pokušaj ponovno kasnije.");
        }
        await signOut(auth);
        return;
      }
      await cred.user.getIdToken(true);
      const snap = await getDoc(doc(db, "userIndex", em));
      if (!snap.exists() || snap.data()?.active !== true) {
        await signOut(auth);
        setGreska("Nemaš pristup (nisi dodan u sustav). Javi se adminu.");
        return;
      }

      const { orgId } = snap.data();
      if (!orgId) {
        await signOut(auth);
        setGreska("Račun nije povezan s DVD-om. Javi se administratoru.");
        return;
      }
      const from=loc.state?.from;
      const base=`/app/${orgId}`;
      const equipmentRoute=typeof from==="string"&&[base+"/popis-opreme?",base+"/qr-oprema?"].some(prefix=>from.startsWith(prefix));
      nav(equipmentRoute?from:base, { replace: true });
    } catch (err) {
      console.error("[Auth] signIn error:", err);
      if (auth.currentUser) await signOut(auth).catch(() => {});
      setGreska(err?.code === "permission-denied" ? "Nemaš aktivan pristup DVD-u. Javi se administratoru." : humanizeAuthError(err?.code));
    } finally {
      setLoading(false);
    }
  }

  async function onResetPassword() {
    setGreska("");
    setInfo("");

    const em = email.trim().toLowerCase();
    if (!em) {
      setGreska("Upiši email pa klikni 'Zaboravljena lozinka'.");
      return;
    }

    try {
      await sendPasswordResetEmail(auth, em);
      setInfo("📧 Poslan je email za reset lozinke. Provjeri inbox ili spam.");
    } catch (err) {
      console.error("[Auth] reset failed:", err);
      setGreska("Ne mogu poslati reset. Provjeri email ili pokušaj kasnije.");
    }
  }

  // ✅ Soft modern "link" stil (nije <button> => ne dira ga globalni button CSS)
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
    textAlign: "left",
    userSelect: "none",
  };

  const linkHoverIn = (e) => {
    e.currentTarget.style.background = "#f3f4f6";
    e.currentTarget.style.color = "#111827";
  };

  const linkHoverOut = (e) => {
    e.currentTarget.style.background = "transparent";
    e.currentTarget.style.color = "#4b5563";
  };

  const onKeyActivate = (fn) => (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fn();
    }
  };

  // ✅ Eye toggle kao <span> (ne može ga obojati globalni button stil)
  const eyeStyle = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    background: "transparent",
    border: "none",
    marginLeft: 8,
    cursor: "pointer",
    fontSize: 18,
    lineHeight: 1,
    userSelect: "none",
    padding: 2,
    borderRadius: 6,
  };

  const eyeHoverIn = (e) => {
    e.currentTarget.style.background = "rgba(0,0,0,0.06)";
  };

  const eyeHoverOut = (e) => {
    e.currentTarget.style.background = "transparent";
  };

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-logoWrap">
          <img className="login-logo" src="/logo.png" alt="FireTrack" />
        </div>

        <h1 className="login-title">Prijava korisnika</h1>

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
              type={showPass ? "text" : "password"}
              placeholder="Lozinka"
              value={lozinka}
              onChange={(e) => setLozinka(e.target.value)}
              autoComplete="current-password"
              required
            />

            {/* ✅ Toggle nije button */}
            <span
              role="button"
              tabIndex={0}
              onClick={() => setShowPass((s) => !s)}
              onKeyDown={onKeyActivate(() => setShowPass((s) => !s))}
              aria-label={showPass ? "Sakrij lozinku" : "Prikaži lozinku"}
              title={showPass ? "Sakrij" : "Prikaži"}
              style={eyeStyle}
              onMouseEnter={eyeHoverIn}
              onMouseLeave={eyeHoverOut}
            >
              {showPass ? "🙈" : "👁️"}
            </span>
          </div>

          {greska ? <div className="login-error">{greska}</div> : null}
          {info ? <div className="login-info">{info}</div> : null}

          <button className="login-btn" type="submit" disabled={loading}>
            {loading ? "Prijava..." : "Prijava"}
          </button>

          {/* ✅ Linkovi nisu <button> */}
          <div style={{ marginTop: 14, display: "grid", gap: 8 }}>
            <span
              role="button"
              tabIndex={0}
              onClick={onResetPassword}
              onKeyDown={onKeyActivate(onResetPassword)}
              style={softLinkStyle}
              onMouseEnter={linkHoverIn}
              onMouseLeave={linkHoverOut}
            >
              Zaboravljena lozinka?
            </span>

            <span
              role="button"
              tabIndex={0}
              onClick={() => nav("/registracija")}
              onKeyDown={onKeyActivate(() => nav("/registracija"))}
              style={softLinkStyle}
              onMouseEnter={linkHoverIn}
              onMouseLeave={linkHoverOut}
            >
              Kreiraj račun (prvi put)
            </span>
          </div>
        </form>

        <div className="login-sub">FireTrack • interna aplikacija</div>
      </div>
    </div>
  );
}