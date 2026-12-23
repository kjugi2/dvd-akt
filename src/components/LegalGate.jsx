import {useEffect,useState} from "react";
import {signOut} from "firebase/auth";
import {auth,db} from "../lib/firebase";
import {recordAcceptance,readAcceptance,canAccept} from "../legal/acceptance";
import LegalChecks,{LegalLinks} from "./LegalChecks";
import {LoginBrand} from "../pages/Prijava";

export default function LegalGate({user,children}){
 const uid=user.uid;
 const [status,setStatus]=useState("loading"),[retry,setRetry]=useState(0),[terms,setTerms]=useState(false),[privacy,setPrivacy]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{
  let live=true;setStatus("loading");setError("");
  readAcceptance(db,uid).then(ok=>{if(live)setStatus(ok?"accepted":"required");},()=>{if(live)setStatus("error");});
  return()=>{live=false;};
 },[uid,retry]);
 async function accept(e){
  e.preventDefault();if(busy||!canAccept(terms,privacy)||auth.currentUser?.uid!==uid)return;
  setBusy(true);setError("");
  try{await recordAcceptance(db,uid,terms,privacy);if(auth.currentUser?.uid===uid)setStatus("accepted");}
  catch{setError("Prihvaćanje nije spremljeno. Pokušaj ponovno ili se obrati podršci.");}
  finally{setBusy(false);}
 }
 if(status==="accepted")return children;
 return <div className="login-screen"><main className="login-card">
  <LoginBrand/><h1 className="login-title">Uvjeti korištenja</h1>
  {status==="loading"?<p role="status" className="login-info">Provjera prihvaćanja uvjeta…</p>:status==="error"?<><p role="alert" className="login-error">Provjera uvjeta trenutačno nije dostupna. Pristup nije otvoren.</p><button className="login-btn" type="button" onClick={()=>setRetry(r=>r+1)}>Pokušaj ponovno</button></>:<>
    <p className="login-intro">Prije nastavka rada pročitaj dokumente i potvrdi oba polja. Evidentirat će se datum i verzija uvjeta.</p>
    <form className="login-form" onSubmit={accept}>
    <LegalChecks terms={terms} privacy={privacy} onTerms={setTerms} onPrivacy={setPrivacy} disabled={busy}/>
    {error&&<p role="alert" className="login-error">{error}</p>}
    <button className="login-btn" disabled={busy||!canAccept(terms,privacy)} type="submit">{busy?"Spremanje…":"Prihvati i nastavi"}</button></form>
  </>}
  <div className="login-actions"><button className="login-link" type="button" disabled={busy} onClick={()=>signOut(auth).catch(()=>setError("Odjava nije uspjela."))}>Odjavi se</button></div>
  <LegalLinks/>
 </main></div>;
}
