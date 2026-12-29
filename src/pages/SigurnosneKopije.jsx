import {useEffect,useRef,useState} from "react";
import useActiveOrg from "../hooks/useActiveOrg";
import FireTrackIcon from "../components/FireTrackIcon";
import {BACKUP_GROUPS} from "../services/backupData.js";
import {downloadBackup,exportOrgBackup} from "../services/backup.js";
import "./SigurnosneKopije.css";

import {YOUTH_BACKUP_KEYS} from "./orgMode";
const formats=[
  {key:"zip",label:"Potpuna kopija (.zip)",description:"Excel + JSON + upute. Preporučeno.",icon:"backup"},
  {key:"xlsx",label:"Excel (.xlsx)",description:"Čitljivi listovi za pregled, filtre i ispis; dugi sadržaji mogu biti skraćeni.",icon:"list"},
  {key:"json",label:"Podaci (.json)",description:"Izvorni zapisi za budući povrat podataka.",icon:"document"},
];
const icons={clanovi:"users",dogadaji:"calendar",katalozi:"list",vozila:"truck",kilometraza:"gauge",odrzavanje:"wrench",inventar:"boxes",zaduzenja:"clipboard",posudbe:"loan",kontrolna:"checkbook",atesti:"shield",izvjestaji:"document",postavke:"key"};

export default function SigurnosneKopije(){
  const session=useActiveOrg(),{orgId,role,active,user}=session;
  const groups=BACKUP_GROUPS.filter(g=>session.orgType!=="youth"||YOUTH_BACKUP_KEYS.includes(g.key)),all=groups.map(g=>g.key);
  const [selected,setSelected]=useState(all),[format,setFormat]=useState("zip");
  const [progress,setProgress]=useState(null),[error,setError]=useState(""),[done,setDone]=useState(null);
  const mounted=useRef(false),running=useRef(false),latest=useRef(session);
  latest.current=session;
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const busy=progress!==null;
  if(role!=="admin"||!active||!orgId)return null;
  const toggle=key=>{setDone(null);setSelected(old=>old.includes(key)?old.filter(k=>k!==key):[...old,key]);};
  async function start(){
    if(running.current||!selected.length)return;
    const assertActive=()=>{
      const s=latest.current;
      if(!mounted.current||!s.active||s.role!=="admin"||s.orgId!==orgId||s.user?.uid!==user?.uid)
        throw Error("Pristup je promijenjen. Preuzimanje je prekinuto.");
    };
    running.current=true;setDone(null);setError("");setProgress({index:0,total:selected.length,label:"Provjera pristupa"});
    try{
      const result=await exportOrgBackup({orgId,user,selected,format,assertActive,onProgress:p=>{assertActive();setProgress(p);}});
      assertActive();
      downloadBackup(result.file);
      setDone({name:result.file.name,documents:result.documents,org:result.name});
    }catch(e){
      if(mounted.current)setError(e?.code==="permission-denied"?"Pristup dijelu podataka je odbijen. Kopija nije preuzeta. Provjeri dozvole i pokušaj ponovno.":e?.code==="unavailable"?"Baza trenutno nije dostupna. Provjeri internetsku vezu i pokušaj ponovno.":e?.message||"Kopija nije izrađena. Pokušaj ponovno.");
    }finally{running.current=false;if(mounted.current)setProgress(null);}
  }
  return <main className="ft-backup">
    <header className="ft-backup-head">
      <div className="ft-backup-title"><span className="ft-backup-icon"><FireTrackIcon name="backup" size={25}/></span><div><h2>Sigurnosne kopije i izvoz</h2><p>Preuzmi podatke svog društva na računalo ili mobilni uređaj.</p></div></div>
      <span className="ft-backup-admin"><FireTrackIcon name="shield" size={16}/> Administratorski pristup</span>
    </header>
    <section className="ft-backup-panel" aria-labelledby="backup-select">
      <div className="ft-backup-section-head"><div><h3 id="backup-select">Odaberi evidencije</h3><p>{selected.length} od {all.length} odabranih</p></div>
        <div className="ft-backup-actions"><button type="button" className="ft-backup-quiet" onClick={()=>{setSelected(all);setDone(null);}} disabled={busy||selected.length===all.length}>Odaberi sve</button><button type="button" className="ft-backup-quiet" onClick={()=>{setSelected([]);setDone(null);}} disabled={busy||!selected.length}>Poništi odabir</button></div>
      </div>
      <div className="ft-backup-grid">{groups.map(g=><label key={g.key} className={"ft-backup-option"+(selected.includes(g.key)?" selected":"")}>
        <input type="checkbox" checked={selected.includes(g.key)} disabled={busy} onChange={()=>toggle(g.key)}/>
        <span className="ft-backup-module-icon"><FireTrackIcon name={icons[g.key]} size={20}/></span><span><strong>{g.label}</strong><small>{g.description}</small></span>
      </label>)}</div>
      <p className="ft-backup-hint">Statistika i podmladak proizlaze iz evidencija članova i događaja. Za čitljive nazive povezanih osoba, vozila i opreme odaberi i njihove evidencije.</p>
    </section>
    <section className="ft-backup-panel" aria-labelledby="backup-format">
      <h3 id="backup-format">Format sigurnosne kopije</h3>
      <div className="ft-backup-formats">{formats.map(f=><label key={f.key} className={"ft-backup-option"+(format===f.key?" selected":"")}>
        <input type="radio" name="backup-format" checked={format===f.key} disabled={busy} onChange={()=>{setFormat(f.key);setDone(null);}}/>
        <span className="ft-backup-module-icon"><FireTrackIcon name={f.icon} size={20}/></span><span><strong>{f.label}</strong><small>{f.description}</small></span>
      </label>)}</div>
      <div className="ft-backup-notice"><FireTrackIcon name="warning" size={21}/><div><strong>Čuvaj kopiju na sigurnom mjestu.</strong><p>Datoteke mogu sadržavati OIB, osobne podatke, liječničke i podatke djece. Nisu šifrirane. Preporučujemo zaštićeni disk i još jednu sigurnu kopiju. Za dosljedno stanje nemoj mijenjati evidencije tijekom izrade.</p><p>Izvoz ne mijenja bazu. Ne sadrži lozinke, Firebase Authentication račune, globalni indeks korisnika ni sadržaj vanjskih privitaka. Automatski povrat podataka još nije dostupan.</p></div></div>
      {progress&&<div className="ft-backup-progress" role="status"><span>{progress.label}… ({progress.index}/{progress.total})</span><progress max={progress.total||1} value={progress.index}/></div>}
      {error&&<div className="ft-backup-error" role="alert">{error}</div>}
      {done&&<div className="ft-backup-success" role="status"><strong>Preuzimanje je pokrenuto.</strong><span>{done.name} · {done.documents} dokumenata</span><span>Provjeri mapu Preuzimanja ili lokaciju koju si odabrao.</span></div>}
      <div className="ft-backup-footer"><span>{selected.length} evidencija · {formats.find(f=>f.key===format).label}</span><button type="button" className="ft-backup-primary" disabled={busy||!selected.length} onClick={start}><FireTrackIcon name="backup" size={20}/>{busy?"Izrada kopije…":"Izradi i preuzmi kopiju"}</button></div>
    </section>
  </main>;
}
