// src/pages/Registracija.jsx
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createUserWithEmailAndPassword, sendEmailVerification, signOut, setPersistence, browserSessionPersistence } from "firebase/auth";
import { AUTH_ACTION_SETTINGS } from "../constants/site";
import { LoginBrand } from "./Prijava";
import {LEGAL_ACCEPTANCE_REQUIRED} from "../legal/documents";
import {recordAcceptance,canAccept} from "../legal/acceptance";
import LegalChecks,{LegalLinks} from "../components/LegalChecks";
import { auth, authReady, db } from "../lib/firebase";
import "./prijava.css";

function emailKey(email) {
  return email.trim().toLowerCase();
}

export default function Registracija() {
  const nav = useNavigate();

  const [email, setEmail] = useState("");
  const [lozinka, setLozinka] = useState("");
  const [terms,setTerms]=useState(false),[privacy,setPrivacy]=useState(false);
  const [loading, setLoading] = useState(false);
  const [greska, setGreska] = useState("");

  async function onSubmit(e) {
    e.preventDefault();
    setGreska("");
    if(LEGAL_ACCEPTANCE_REQUIRED&&!canAccept(terms,privacy)){setGreska("Potvrdi uvjete i politiku privatnosti.");return;}
    setLoading(true);

    try {
      const em = emailKey(email);

      await authReady;
      await setPersistence(auth, browserSessionPersistence);
      const cred = await createUserWithEmailAndPassword(auth, em, lozinka);
      let acceptanceSaved=true;
      if(LEGAL_ACCEPTANCE_REQUIRED){
        try{await recordAcceptance(db,cred.user.uid,terms,privacy);}catch{acceptanceSaved=false;}
      }
      let message;
      try {
        await sendEmailVerification(cred.user, AUTH_ACTION_SETTINGS);
        message = "Račun je kreiran. Potvrdi e-mail preko primljene poveznice pa se prijavi. Pristup DVD-u mora odobriti administrator društva ili SuperAdmin.";
      } catch (verificationError) {
        console.error("[Auth] verification failed:", verificationError?.code);
        message = "Račun je kreiran, ali potvrda nije poslana. Prijavi se kako bi ponovno zatražio potvrdu.";
      }
      if(!acceptanceSaved)message+=" Potvrde uvjeta moraš ponovno zabilježiti pri prvoj prijavi.";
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

  return (
    <div className="login-screen">
      <div className="login-card">
        <LoginBrand />

        <h1 className="login-title">Registracija</h1>
        <p className="login-info">Registriraj se adresom e-maila kojoj je administrator dodijelio pristup. Nakon potvrde e-maila prijavi se u FireTrack.</p>

        <form onSubmit={onSubmit} className="login-form">
          <div className="login-field">
            <span className="login-icon" aria-hidden="true">✉️</span>
            <input
              className="login-input"
              type="email"
              placeholder="E-mail adresa" aria-label="E-mail adresa"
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
              placeholder="Lozinka" aria-label="Lozinka"
              value={lozinka}
              onChange={(e) => setLozinka(e.target.value)}
              autoComplete="new-password"
              required
            />
          </div>

          {LEGAL_ACCEPTANCE_REQUIRED&&<LegalChecks terms={terms} privacy={privacy} onTerms={setTerms} onPrivacy={setPrivacy} disabled={loading}/>}
          {greska ? <div className="login-error">{greska}</div> : null}

          <button className="login-btn" type="submit" disabled={loading||(LEGAL_ACCEPTANCE_REQUIRED&&!canAccept(terms,privacy))}>
            {loading ? "Kreiram..." : "Kreiraj račun"}
          </button>

          <div className="login-foot"><button type="button" className="login-link" onClick={()=>nav("/prijava")}>Imam račun → prijava</button></div>
        </form>

        <LegalLinks/><div className="login-sub">© 2026 FireTrack</div>
      </div>
    </div>
  );
}