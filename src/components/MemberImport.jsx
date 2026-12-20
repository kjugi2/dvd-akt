import {useEffect,useMemo,useRef,useState} from "react";
import {collection,doc,getDocsFromServer,serverTimestamp,writeBatch,runTransaction} from "firebase/firestore";
import {db} from "../lib/firebase";
import {IMPORT_HEADER,parseMemberImport,partitionMembers,MEDICAL_IMPORT_HEADER,parseMedicalImport,partitionMedical} from "../pages/memberImportUtils";
import {formatMemberDate} from "../pages/clanoviUtils";

export default function MemberImport({orgId,members,onClose,onSuccess}){
  const [raw,setRaw]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[mode,setMode]=useState("members");
  const medical=mode==="medical";
  const gate=useRef(false),dialog=useRef(null);
  const parsed=useMemo(()=>medical?parseMedicalImport(raw):parseMemberImport(raw),[raw,medical]);
  const {accepted,skipped}=useMemo(()=>(medical?partitionMedical:partitionMembers)(parsed.rows,members),[parsed.rows,members,medical]);
  useEffect(()=>{
    const previous=document.activeElement;dialog.current?.querySelector("textarea")?.focus();
    const key=e=>{
      if(e.key==="Escape"&&!gate.current)onClose();
      if(e.key==="Tab"){
        const els=[...dialog.current.querySelectorAll("button:not(:disabled),textarea:not(:disabled)")];
        if(e.shiftKey&&document.activeElement===els[0]){e.preventDefault();els.at(-1)?.focus();}
        else if(!e.shiftKey&&document.activeElement===els.at(-1)){e.preventDefault();els[0]?.focus();}
      }
    };
    document.addEventListener("keydown",key);
    return()=>{document.removeEventListener("keydown",key);if(previous?.isConnected)previous.focus();};
  },[onClose]);
  async function save(){
    if(gate.current||parsed.errors.length||!accepted.length||!orgId)return;
    gate.current=true;setBusy(true);setError("");
    try{
      const ref=collection(db,"orgs",orgId,"clanovi");
      const snap=await getDocsFromServer(ref);
      const actual=(medical?partitionMedical:partitionMembers)(parsed.rows,snap.docs.map(d=>({...d.data(),id:d.id})));
      // Nikad automatski ne prepisuj postojeće članove. Upozori ako se pregled promijenio.
      if(actual.accepted.length!==accepted.length||actual.accepted.some((r,i)=>r.line!==accepted[i].line||r.memberId!==accepted[i].memberId||r.oldStart!==accepted[i].oldStart||r.oldEnd!==accepted[i].oldEnd)){
        setError("Evidencija se promijenila. Zatvori pregled i otvori masovni unos ponovno prije spremanja.");return;
      }
      if(medical){
        // Svi ciljani dokumenti se čitaju prije upisa; istodobna izmjena prekida transakciju.
        await runTransaction(db,async tx=>{
          const docs=await Promise.all(actual.accepted.map(r=>tx.get(doc(ref,r.memberId))));
          const current=partitionMedical(actual.accepted,docs.filter(d=>d.exists()).map(d=>({...d.data(),id:d.id})));
          if(current.accepted.length!==actual.accepted.length||current.accepted.some((r,i)=>r.memberId!==actual.accepted[i].memberId||r.oldStart!==actual.accepted[i].oldStart||r.oldEnd!==actual.accepted[i].oldEnd))throw Error("Promjena podataka");
          current.accepted.forEach(r=>tx.update(doc(ref,r.memberId),{lijecnickiDatum:r.payload.lijecnickiDatum,lijecnicki:r.payload.lijecnicki,updatedAt:serverTimestamp()}));
        });
      }else{
        const batch=writeBatch(db);
        actual.accepted.forEach(r=>batch.set(doc(ref),{...r.payload,createdAt:serverTimestamp()}));
        await batch.commit();
      }
      onSuccess(actual.accepted.length,actual.skipped.length,medical);
    }catch{setError("Unos nije potvrđen. Provjeri vezu i popis članova prije ponovnog pokušaja.");}
    finally{gate.current=false;setBusy(false);}
  }
  return <div className="cm-overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!gate.current)onClose();}}>
    <div className="cm-modal cm-import-modal" role="dialog" aria-modal="true" aria-label="Masovni unos članova" ref={dialog}>
      <header className="cm-modal-header"><div><h3>Masovni unos evidencije</h3><p className="cm-help">Zalijepi popis iz Excela ili tekst odvojen točka-zarezom. Pregledaj podatke prije spremanja.</p></div><button className="cm-quiet cm-close" disabled={busy} onClick={onClose} aria-label="Zatvori">×</button></header>
      <div className="cm-modal-body"><div className="cm-header-actions">{[["members","Novi članovi"],["medical","Liječnički pregledi"]].map(([key,label])=><button key={key} type="button" className={mode===key?"cm-primary":"cm-quiet"} disabled={busy} onClick={()=>{if(mode!==key){setMode(key);setRaw("");setError("");}}}>{label}</button>)}</div><section className="cm-form-section"><label className="cm-field"><span>{medical?"Popis liječničkih pregleda":"Popis članova"}</span><textarea rows={7} disabled={busy} value={raw} onChange={e=>{setRaw(e.target.value);setError("");}} placeholder={medical?MEDICAL_IMPORT_HEADER:IMPORT_HEADER}/></label><p className="cm-help">Redoslijed stupaca: {medical?MEDICAL_IMPORT_HEADER:IMPORT_HEADER}. {medical?"Svi stupci su obavezni. Ažuriraju se samo datumi pregleda točno podudarnog člana.":"Više dužnosti odvoji zarezom; nepoznate podatke ostavi praznima."}</p></section>
      {parsed.errors.length>0&&<div className="cm-error" role="alert">{parsed.errors.map(e=><div key={e}>{e}</div>)}</div>}
      {parsed.rows.length>0&&<section className="cm-form-section"><h4>Pregled · {accepted.length} {medical?"za ažuriranje":"novih"} · {skipped.length} preskočenih</h4>
        <div className="cm-import-preview">{parsed.rows.map(({line,payload:p})=><div className="cm-import-row" key={line}><div><strong>{p.ime} {p.prezime}</strong><small>{formatMemberDate(p.datumRodenja)}{medical?" · Obavljen "+formatMemberDate(p.lijecnickiDatum)+" · Vrijedi do "+formatMemberDate(p.lijecnicki):" · "+p.uloga+(p.imeRoditelja?" · Roditelj: "+p.imeRoditelja:"")+(p.oib?" · OIB upisan":"")}</small>{!medical&&p.duznosti.length>0&&<small>{p.duznosti.join(", ")}</small>}</div><span className={"cm-status cm-status-"+(accepted.some(r=>r.line===line)?"valid":"soon")}>{accepted.some(r=>r.line===line)?(medical?"Ažuriranje":"Novi"):(medical?skipped.find(r=>r.line===line)?.reason:"Mogući duplikat")}</span></div>)}</div><p className="cm-help">{medical?"Nepodudarni, dvostruki i noviji zapisi se preskaču. Drugi podaci članova ostaju nepromijenjeni.":"Mogući duplikati se preskaču. Postojeći podaci ostaju nepromijenjeni."}</p></section>}
      {error&&<div className="cm-error" role="alert">{error}</div>}</div>
      <footer className="cm-modal-footer"><button className="cm-quiet" disabled={busy} onClick={onClose}>Odustani</button><button className="cm-primary" disabled={busy||!accepted.length||!!parsed.errors.length} onClick={save}>{busy?"Spremanje…":medical?"Ažuriraj "+accepted.length+" pregleda":"Dodaj "+accepted.length+" članova"}</button></footer>
    </div>
  </div>;
}
