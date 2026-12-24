import {useState} from "react";
import {db} from "../lib/firebase";
import {isInterventionLocked} from "../pages/interventionLockUtils";
import {setInterventionLockInDb} from "../services/interventionLock";

export default function InterventionLockAction({event,session,canLock,canUnlock,className="ev-quiet"}){
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const locked=isInterventionLocked(event);
  if(locked?!canUnlock:!canLock)return null;
  async function change(){
    if(busy)return;
    const message=locked?"Otključati intervenciju? Ovlašteni korisnici ponovno će moći mijenjati zapis.":"Zaključati intervenciju? Nakon zaključavanja podaci, vremena članova i fotografije više se ne mogu mijenjati niti se intervencija može obrisati. Otključavanje je moguće samo zapovjedniku ili administratoru.";
    if(!window.confirm(message))return;
    setBusy(true);setError("");
    try{await setInterventionLockInDb(db,session.orgId,event,!locked,session.user?.uid);}
    catch(e){setError(e.code==="permission-denied"?"Nemaš ovlast za ovu radnju ili se status promijenio.":e.message||"Promjena statusa nije uspjela.");}
    finally{setBusy(false);}
  }
  return <><button type="button" className={className} disabled={busy} onClick={change}>{busy?"Spremanje…":locked?"Otključaj intervenciju":"Zaključaj intervenciju"}</button>{error&&<span className="ev-lock-error" role="alert">{error}</span>}</>;
}
