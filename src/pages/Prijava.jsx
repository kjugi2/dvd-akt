import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { signInWithEmailAndPassword, signInWithPopup, GoogleAuthProvider, setPersistence, browserLocalPersistence, browserSessionPersistence, sendPasswordResetEmail, sendEmailVerification, signOut } from "firebase/auth";
import { doc, getDocFromServer } from "firebase/firestore";
import { auth, db, authReady } from "../lib/firebase";
import { AUTH_ACTION_SETTINGS } from "../constants/site";
import { isMobileDevice, rememberAllowed, REMEMBER_KEY, loginDestination, authError } from "./loginUtils";
import "./prijava.css";
import { PwaInstall } from "../pwa/PwaProvider";
import { LegalLinks } from "../components/LegalChecks";

const SUPERADMIN_UID = import.meta.env.VITE_SUPERADMIN_UID;
export function LoginBrand(){return <div className="login-logoWrap"><span className="login-wordmark" aria-label="FireTrack"><span>Fire</span>Track</span></div>;}
export function GoogleMark(){return <svg viewBox="0 0 48 48" width="21" height="21" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11c-.5 2.5-1.9 4.7-4.1 6.1v5.1h6.6c3.9-3.6 6.1-8.8 6.1-14.9Z"/><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.1c-1.8 1.2-4.1 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.4H5.8v5.3C9.2 39.5 16 44 24 44Z"/><path fill="#FBBC05" d="M12.6 27.5a12 12 0 0 1 0-7V15H5.8a20 20 0 0 0 0 18Z"/><path fill="#EA4335" d="M24 12c3 0 5.7 1 7.8 3.1l5.8-5.7A19.2 19.2 0 0 0 24 4C16 4 9.2 8.5 5.8 15.1l6.8 5.4C14.2 15.6 18.7 12 24 12Z"/></svg>;}

export default function Prijava(){
  const nav=useNavigate(),loc=useLocation();
  const [email,setEmail]=useState(""),[lozinka,setLozinka]=useState(""),[showPass,setShowPass]=useState(false),[remember,setRemember]=useState(false);
  const [loading,setLoading]=useState(""),[greska,setGreska]=useState(""),[info,setInfo]=useState(loc.state?.message||"");
  const mobile=isMobileDevice();
  async function complete(user){
    const superAdmin=!!SUPERADMIN_UID&&user.uid===SUPERADMIN_UID;
    if(superAdmin){
      await setPersistence(auth,browserSessionPersistence);
      try{localStorage.removeItem(REMEMBER_KEY);}catch{}
      nav(loginDestination(null,true,loc.state?.from),{replace:true});return;
    }
    if(!user.emailVerified){
      try{await sendEmailVerification(user,AUTH_ACTION_SETTINGS);setInfo("Poslana je poveznica za potvrdu e-maila. Otvori je pa se ponovno prijavi.");}
      catch{setInfo("E-mail još nije potvrđen. Provjeri primljenu poruku ili pokušaj ponovno kasnije.");}
      await signOut(auth);return;
    }
    const em=user.email?.trim().toLowerCase();
    if(!em)throw Error("Nedostaje e-mail.");
    await user.getIdToken(true);
    const index=await getDocFromServer(doc(db,"userIndex",em));
    const data=index.data();
    if(!data?.active||!data.orgId||!["admin","member"].includes(data.role)){
      await signOut(auth);setGreska("Nemaš pristup DVD-u. Javi se administratoru.");return;
    }
    const [member,org]=await Promise.all([getDocFromServer(doc(db,"orgs",data.orgId,"members",em)),getDocFromServer(doc(db,"orgs",data.orgId))]);
    if(member.data()?.active!==true||member.data()?.role!==data.role||!org.exists()||(org.data().status??"active")!=="active"){
      await signOut(auth);setGreska("Nemaš aktivan pristup DVD-u. Javi se administratoru.");return;
    }
    try{if(rememberAllowed(mobile,remember))localStorage.setItem(REMEMBER_KEY,user.uid);else localStorage.removeItem(REMEMBER_KEY);}catch{}
    nav(loginDestination(data.orgId,false,loc.state?.from),{replace:true});
  }
  async function login(kind){
    if(loading)return;
    setLoading(kind);setGreska("");setInfo("");
    try{
      await authReady;
      // Default to the current tab. The mobile choice is opt-in; no password is stored by FireTrack.
      await setPersistence(auth,rememberAllowed(mobile,remember)?browserLocalPersistence:browserSessionPersistence);
      let cred;
      if(kind==="google"){
        const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:"select_account"});
        cred=await signInWithPopup(auth,provider);
      }else cred=await signInWithEmailAndPassword(auth,email.trim().toLowerCase(),lozinka);
      await complete(cred.user);
    }catch(error){
      if(auth.currentUser)await signOut(auth).catch(()=>{});
      setGreska(authError(error?.code));
    }finally{setLoading("");}
  }
  async function reset(){
    if(loading)return;
    setGreska("");setInfo("");
    if(!email.trim()){setGreska("Upiši e-mail adresu za promjenu lozinke.");return;}
    setLoading("reset");
    try{await sendPasswordResetEmail(auth,email.trim().toLowerCase(),AUTH_ACTION_SETTINGS);setInfo("Ako račun postoji, primit ćeš poveznicu za promjenu lozinke. Provjeri i neželjenu poštu.");}
    catch(error){setGreska(authError(error?.code));}finally{setLoading("");}
  }
  return <div className="login-screen"><main className="login-card">
    <LoginBrand/><h1 className="login-title">Prijava korisnika</h1>
    <p className="login-intro">Pristupi svojem vatrogasnom društvu.</p>
    <form className="login-form" onSubmit={e=>{e.preventDefault();void login("password");}}>
      <label className="login-label" htmlFor="login-email">E-mail adresa</label>
      <div className="login-field"><input id="login-email" className="login-input" type="email" placeholder="ime@primjer.hr" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username" required disabled={!!loading}/></div>
      <label className="login-label" htmlFor="login-password">Lozinka</label>
      <div className="login-field"><input id="login-password" className="login-input" type={showPass?"text":"password"} placeholder="Unesi lozinku" value={lozinka} onChange={e=>setLozinka(e.target.value)} autoComplete="current-password" required disabled={!!loading}/>
      <button className="login-eye" type="button" onClick={()=>setShowPass(v=>!v)} aria-label={showPass?"Sakrij lozinku":"Prikaži lozinku"}><svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>{showPass&&<path d="M3 3l18 18"/>}</svg></button></div>
      {mobile&&<label className="login-remember"><input type="checkbox" checked={remember} disabled={!!loading} onChange={e=>setRemember(e.target.checked)}/><span>Zapamti me na ovom uređaju <small>Samo na osobnom telefonu. Automatska odjava i dalje vrijedi.</small></span></label>}
      {greska&&<div className="login-error" role="alert">{greska}</div>}
      {info&&<div className="login-info" role="status">{info}</div>}
      <button className="login-btn" type="submit" disabled={!!loading}>{loading==="password"?"Prijava…":"Prijava"}</button>
      <div className="login-divider"><span>ili</span></div>
      <button className="login-google" type="button" disabled={!!loading} onClick={()=>void login("google")}><GoogleMark/>{loading==="google"?"Google prijava…":"Prijava putem Google računa"}</button>
      <div className="login-actions"><button type="button" className="login-link" disabled={!!loading} onClick={reset}>Zaboravljena lozinka?</button><Link className="login-link" to="/registracija">Aktiviraj korisnički račun</Link></div>
    </form>
    <PwaInstall/><LegalLinks/><div className="login-sub">© 2026 FireTrack</div>
  </main></div>;
}
