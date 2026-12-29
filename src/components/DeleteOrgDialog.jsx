import {SUPERADMIN_UID} from "../constants/superAdmin.js";
import {useEffect,useRef,useState} from "react";
import {getFunctions,httpsCallable} from "firebase/functions";
import {getApp} from "firebase/app";
import {auth} from "../lib/firebase";
import {YOUTH_BACKUP_KEYS} from "../pages/orgMode";
import {BACKUP_GROUPS} from "../services/backupData";
import {downloadBackup,exportOrgBackup} from "../services/backup";
import FireTrackIcon from "./FireTrackIcon";
import {canStartDeletion,DELETE_CONFIRMATION} from "../pages/superAdminUtils";

export default function DeleteOrgDialog({org,user,onClose,onDeleted}){
  const [step,setStep]=useState(1),[acknowledged,setAcknowledged]=useState(false),[typed,setTyped]=useState(""),[confirmation,setConfirmation]=useState("");
  const [backup,setBackup]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const dialog=useRef(null),busyRef=useRef(false);
  const retry=org.status==="deleting";
  useEffect(()=>{
    const el=dialog.current;el.showModal();
    return()=>{if(el.open)el.close();};
  },[]);
  const close=()=>{if(!busyRef.current)onClose();};
  const checkSession=()=>{
    if(!user?.uid||auth.currentUser?.uid!==user.uid||user.uid!==SUPERADMIN_UID)throw Error("Prijava je promijenjena.");
  };
  async function createBackup(){
    if(busyRef.current||retry)return;
    busyRef.current=true;setBusy(true);setError("");setBackup("Izrada kopije…");
    try{
      checkSession();
      const {file}=await exportOrgBackup({orgId:org.id,user,selected:BACKUP_GROUPS.filter(g=>org.orgType!=="youth"||YOUTH_BACKUP_KEYS.includes(g.key)).map(g=>g.key),format:"zip",allowInactive:true,assertActive:checkSession,onProgress:p=>setBackup("Kopiranje: "+p.label+"…")});
      downloadBackup(file);
      setBackup("Preuzimanje je pokrenuto. Provjeri ZIP datoteku prije nastavka.");
    }catch(e){setError(e.message||"Sigurnosna kopija nije izrađena.");setBackup("");}
    finally{busyRef.current=false;setBusy(false);}
  }
  async function remove(){
    if(busyRef.current||step!==3||!acknowledged||typed!==org.name||confirmation!==DELETE_CONFIRMATION||!canStartDeletion(org))return;
    busyRef.current=true;setBusy(true);setError("");
    try{
      checkSession();
      const callable=httpsCallable(getFunctions(getApp(),"europe-west1"),"deleteFireTrackOrg",{timeout:550000});
      const result=await callable({orgId:org.id,orgName:typed,confirmation,acknowledged});
      if(result.data?.deleted!==true||result.data.orgId!==org.id)throw Error("Brisanje nije potvrđeno. Provjeri stanje u popisu društava.");
      onDeleted(org);
    }catch(e){
      setError(["functions/unavailable","functions/not-found","functions/deadline-exceeded"].includes(e.code)?"Funkcija nije dostupna ili još radi. Provjeri stanje društva; trajno brisanje zahtijeva objavljenu Firebase funkciju.":(e.message||"Brisanje nije uspjelo. Provjeri stanje društva."));
      busyRef.current=false;setBusy(false);
    }
  }
  return <dialog ref={dialog} className="sa-delete-dialog" aria-labelledby="sa-delete-title" onCancel={e=>{e.preventDefault();close();}}><div className="sa-delete-content">
    <header><span className="sa-delete-icon"><FireTrackIcon name="warning" size={25}/></span><div><h3 id="sa-delete-title">{retry?"Nastavi trajno brisanje":"Trajno obriši društvo"}</h3><span>Potvrda {step} od 3</span></div><button type="button" className="sa-button sa-delete-close" aria-label="Zatvori" onClick={close} disabled={busy}>×</button></header>
    <div className="sa-delete-target"><strong>{org.name}</strong><small>ID: {org.id}</small></div>
    {step===1&&<>
      <p>{retry?"Brisanje je ranije pokrenuto i možda nisu svi podaci ostali sačuvani. Društvo se ne može više aktivirati.":"Ova radnja nepovratno uklanja sve evidencije odabranog društva, uključujući članove, događaje, vozila, inventure, priloge, korisničke dozvole i dnevnik pristupa."}</p>
      <p>Prijavni računi u Firebase Authentication ostaju, ali više nemaju pristup obrisanom DVD-u. Podaci drugih društava neće se brisati.</p>
      {!retry&&<div className="sa-delete-backup"><strong>Sigurnosna kopija prije brisanja</strong><p>Preuzmi poznate evidencije, uključujući fotografije, u ZIP-u. Kopija nije šifrirana i automatski povrat nije dostupan.</p>{org.orgType==="youth"&&<p>Ova kopija obuhvaća samo evidencije mladeži. Ako je društvo nekada koristilo standardni način, prije brisanja prebaci ga na standardni način i izradi kopiju svih evidencija.</p>}<button className="sa-button" type="button" onClick={createBackup} disabled={busy}><FireTrackIcon name="backup"/> Izradi sigurnosnu kopiju</button>{backup&&<small role="status">{backup}</small>}</div>}
      <label className="sa-delete-check"><input type="checkbox" checked={acknowledged} disabled={busy} onChange={e=>setAcknowledged(e.target.checked)}/> Razumijem posljedice {retry?"i želim dovršiti brisanje.":"i provjerio sam sigurnosnu kopiju ili svjesno nastavljam bez nje."}</label>
    </>}
    {step===2&&<><p>Provjeri da je odabrano ispravno društvo, zatim upiši njegov naziv točno kako je prikazan.</p><label className="sa-field"><span>Naziv društva</span><input autoComplete="off" value={typed} onChange={e=>setTyped(e.target.value)} placeholder={org.name} disabled={busy}/></label></>}
    {step===3&&<><div className="sa-delete-danger"><strong>Zadnje upozorenje: povrat podataka nije moguć.</strong><p>Brisanje je dopušteno samo za deaktivirano društvo. Radi dodatne zaštite moraš biti ponovno prijavljen unutar posljednjih 10 minuta.</p></div><label className="sa-field"><span>Upiši OBRIŠI za završnu potvrdu</span><input autoComplete="off" value={confirmation} onChange={e=>setConfirmation(e.target.value)} disabled={busy}/></label></>}
    {error&&<div className="sa-delete-danger" role="alert">{error}</div>}
    <footer><button type="button" className="sa-button" disabled={busy} onClick={()=>step>1?setStep(s=>s-1):close()}>{step===1?"Odustani":"Natrag"}</button>{step<3?<button type="button" className="sa-button sa-danger-confirm" disabled={busy||(step===1?!acknowledged:typed!==org.name)} onClick={()=>{setError("");setStep(s=>s+1);}}>Nastavi</button>:<button type="button" className="sa-button sa-danger-confirm" disabled={busy||confirmation!==DELETE_CONFIRMATION} onClick={remove}>{busy?"Brisanje u tijeku…":"Trajno obriši društvo"}</button>}</footer>
  </div></dialog>;
}
