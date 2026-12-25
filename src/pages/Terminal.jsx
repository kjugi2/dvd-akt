import {useEffect,useRef,useState} from "react";
import {Link,Navigate,useNavigate} from "react-router-dom";
import {signOut} from "firebase/auth";
import {collection,onSnapshot,query,orderBy,limit} from "firebase/firestore";
import {auth,db} from "../lib/firebase";
import useActiveOrg from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import FireTrackIcon from "../components/FireTrackIcon";
import {mayView,mayEdit} from "./permissionsUtils";
import {formatCalendarDate} from "./calendarDates";
import {TERMINAL_COLLECTIONS,terminalActionGroups,terminalSnapshot,terminalClock,canRecordPresence} from "./terminalUtils";
import {recordTerminalPresence} from "../services/terminal";
import "./Terminal.css";

function Clock(){
  const [now,setNow]=useState(()=>new Date());
  useEffect(()=>{const timer=setInterval(()=>setNow(new Date()),1000);return()=>clearInterval(timer);},[]);
  const {time,date}=terminalClock(now);
  return <div className="ft-term-clock"><time dateTime={now.toISOString()}>{time}</time><span>{date}</span></div>;
}
function Metric({icon,label,value,tone}){
  return <div className={"ft-term-metric "+(tone||"")}><span className="ft-term-metric-icon"><FireTrackIcon name={icon} size={23}/></span><div><strong>{value??"—"}</strong><small>{label}</small></div></div>;
}
function Panel({title,icon,children,link}){
  return <section className="ft-term-panel"><header><h2><FireTrackIcon name={icon} size={19}/>{title}</h2>{link}</header>{children}</section>;
}
function PresenceHistory({orgId}){
  const [rows,setRows]=useState(null),[problem,setProblem]=useState("");
  useEffect(()=>onSnapshot(query(collection(db,"orgs",orgId,"terminalLog"),orderBy("at","desc"),limit(20)),{includeMetadataChanges:true},snap=>{
    if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites){setRows(snap.docs.map(d=>({...d.data(),id:d.id})));setProblem("");}
  },()=>{setRows(null);setProblem("Dnevnik nije dostupan.");}),[orgId]);
  return <div className="ft-term-history">{problem?<p role="alert">{problem}</p>:!rows?<p>Učitavanje…</p>:!rows.length?<p>Nema zapisa.</p>:rows.map(r=><div key={r.id}><strong>{r.inside?"Dolazak":"Odlazak"}</strong><span>{r.actorEmail}</span><span>{r.at?.toDate?.().toLocaleString("hr-HR",{timeZone:"Europe/Zagreb"})||"—"}</span><span>{r.reason||"—"}</span></div>)}</div>;
}
function TerminalDialog({title,icon,children,close,busy=false}){
  const ref=useRef(null);
  useEffect(()=>{
    const dialog=ref.current;
    dialog.showModal();
    return()=>{if(dialog.open)dialog.close();};
  },[]);
  return <dialog ref={ref} className="ft-term-dialog" aria-labelledby="ft-term-dialog-title"
    onCancel={e=>{e.preventDefault();if(!busy)close();}}>
    <header><h2 id="ft-term-dialog-title"><FireTrackIcon name={icon} size={24}/>{title}</h2><button type="button" aria-label="Zatvori" disabled={busy} onClick={close}>×</button></header>
    <div className="ft-term-dialog-body">{children}</div>
  </dialog>;
}
function ActionTile({tile,open}){
  const className="ft-term-action "+(tile.tone||"");
  const content=<><FireTrackIcon name={tile.icon} size={30}/><span>{tile.label}</span><FireTrackIcon name="chevron" size={17}/></>;
  return tile.choices?<button type="button" className={className} aria-haspopup="dialog" onClick={()=>open(tile.id)}>{content}</button>:<Link className={className} to={tile.to}>{content}</Link>;
}
export default function Terminal(){
  const session=useActiveOrg(),navigate=useNavigate();
  const {orgId,orgName,fullName,user,role,isSuperAdmin,clanId}=session;
  const allowed=mayView(session,"terminal");
  const {data,readyBy,error}=useBookData(allowed?orgId:null,allowed?TERMINAL_COLLECTIONS:[]);
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState(null),[reason,setReason]=useState(""),[history,setHistory]=useState(false),[selection,setSelection]=useState(null);
  const scope=orgId+":"+user?.uid;
  useEffect(()=>{setNotice(null);setReason("");setHistory(false);setBusy(false);setSelection(null);},[scope]);
  if(session.loading)return <div className="ft-term-loading">Učitavanje terminala…</div>;
  if(!allowed)return <Navigate replace to={"/app/"+orgId}/>;
  const status=terminalSnapshot(data,readyBy),actions=terminalActionGroups(session);
  const path="/app/"+orgId+"/terminal",base="/app/"+orgId;
  const inside=data.terminalPresence.some(r=>r.id===clanId&&r.inside===true);
  const canCheck=canRecordPresence(session);
  const selectedGroup=actions.find(a=>a.id===selection&&a.choices);
  const open=id=>{setNotice(null);setReason("");setHistory(false);setSelection(id);};
  const close=()=>{setSelection(null);setReason("");setHistory(false);setNotice(null);};
  async function check(next){
    if(busy||!readyBy.terminalPresence||!canCheck)return;
    setBusy(true);setNotice(null);
    try{await recordTerminalPresence(db,session,next,reason);setReason("");setSelection(null);setHistory(false);setNotice({ok:true,text:next?"Dolazak je spremljen.":"Odlazak je spremljen."});}
    catch(e){setNotice({ok:false,text:e.code==="permission-denied"?"Nemaš ovlast za ovaj unos ili račun nije povezan s članom.":e.message});}
    finally{setBusy(false);}
  }
  async function logout(){
    if(busy)return;
    setBusy(true);
    try{await signOut(auth);navigate("/prijava",{replace:true,state:{from:path}});}
    catch{setNotice({ok:false,text:"Odjava nije uspjela. Pokušaj ponovno."});setBusy(false);}
  }
  const link=path=>base+path+"?terminal=1";
  async function copy(){
    try{await navigator.clipboard.writeText(window.location.origin+window.location.pathname+"#"+path);setNotice({ok:true,text:"Poveznica terminala kopirana."});}
    catch{setNotice({ok:false,text:"Kopiraj adresu iz adresne trake preglednika."});}
  }
  async function fullscreen(){
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
    catch{setNotice({ok:false,text:"Cijeli zaslon nije dostupan u ovom pregledniku. Pokušaj F11."});}
  }
  return <main className="ft-terminal">
    <header className="ft-term-header"><div className="ft-term-brand"><span className="ft-term-logo"><b>Fire</b>Track</span><strong>{orgName||"Vatrogasno društvo"}</strong><span>Terminal spremišta</span></div><Clock/><div className="ft-term-header-actions"><button onClick={fullscreen}><FireTrackIcon name="monitor"/> Cijeli zaslon</button><button onClick={copy}><FireTrackIcon name="document"/> Kopiraj poveznicu</button><Link to={base}><FireTrackIcon name="home"/> Aplikacija</Link></div></header>
    <div className="ft-term-session"><div><FireTrackIcon name="user" size={23}/><span><strong>{fullName||user?.displayName||user?.email}</strong><small>{isSuperAdmin?"SuperAdmin":role==="admin"?"Administrator":"Član"} · osobna sesija</small></span></div><button onClick={logout} disabled={busy}><FireTrackIcon name="logout"/> Odjavi se / drugi korisnik</button></div>
    {notice&&selection===null&&<div role={notice.ok?"status":"alert"} className={"ft-term-notice "+(notice.ok?"ok":"problem")}>{notice.text}<button aria-label="Zatvori obavijest" onClick={()=>setNotice(null)}>×</button></div>}
    <section className="ft-term-metrics" aria-label="Stanje društva">
      <Metric icon="users" label="Evidentirani prisutni" value={status.present} tone="green"/>
      <Metric icon="truck" label="Vozila u garaži" value={status.garage} tone="green"/>
      <Metric icon="pin" label="Vozila na terenu" value={status.trips} tone="blue"/>
      <Metric icon="loan" label="Aktivne posudbe" value={status.loans}/>
      <Metric icon="warning" label="Vozila izvan službe" value={status.badVehicles} tone="red"/>
      <Metric icon="wrench" label="Neispravna oprema" value={status.faults} tone="amber"/>
    </section>
    {error&&<p className="ft-term-warning">Dio evidencija trenutačno nije dostupan. Nepoznato stanje označeno je crticom.</p>}
    <div className="ft-term-main">
      <div className="ft-term-left">
        <Panel title="Brzi unos" icon="plus">
          <button type="button" className="ft-term-presence-hero" aria-haspopup="dialog" onClick={()=>open("presence")}>
            <span className="ft-term-hero-icon"><FireTrackIcon name="building" size={40}/></span>
            <span className="ft-term-hero-label"><strong>Ulazak u spremište</strong><small>Dolazak / odlazak{canCheck&&readyBy.terminalPresence?(inside?" · Dolazak evidentiran":" · Nema otvorenog dolaska"):""}</small></span>
            <FireTrackIcon name="chevron" size={26}/>
          </button>
          {actions.length?<div className="ft-term-actions">{actions.map(tile=><ActionTile key={tile.id} tile={tile} open={open}/>)}</div>:<p className="ft-term-empty">Za ostale unose potrebne su odgovarajuće ovlasti za terminal i pojedinu evidenciju.</p>}
        </Panel>
      </div>
      <aside className="ft-term-right">
        <Panel title="Važne obavijesti" icon="bell" link={mayView(session,"oglasnaPloca")&&<Link to={link("/oglasna-ploca")}>Oglasna ploča →</Link>}>
          <div className="ft-term-alerts">{status.overdue>0&&<div className="ft-term-alert red"><FireTrackIcon name="warning"/><span>Posudbe s isteklim rokom</span><strong>{status.overdue}</strong></div>}{status.badVehicles>0&&<div className="ft-term-alert red"><FireTrackIcon name="truck"/><span>Vozila izvan službe</span><strong>{status.badVehicles}</strong></div>}{status.faults>0&&<div className="ft-term-alert amber"><FireTrackIcon name="wrench"/><span>Otvoreni kvarovi opreme</span><strong>{status.faults}</strong></div>}{status.announcements?.map(r=><div className={"ft-term-alert "+(r.important?"amber":"")} key={r.id}><FireTrackIcon name="megaphone"/><span>{r.title}</span></div>)}</div>
          {!status.overdue&&!status.badVehicles&&!status.faults&&!status.announcements?.length&&<p className="ft-term-empty">{status.announcements===null?"Nema dostupnih objava.":"Nema novih objava ni prikazanih upozorenja."}</p>}
        </Panel>
        <Panel title="Sljedeći termini" icon="calendar" link={mayView(session,"kalendar")&&<Link to={link("/kalendar")}>Kalendar →</Link>}>
          {status.upcoming?.length?<div className="ft-term-events">{status.upcoming.map(r=><div key={r.id}><span className="ft-term-day">{r.start.slice(8,10)}<small>{r.start.slice(5,7)}.</small></span><div><strong>{r.title}</strong><small>{formatCalendarDate(r.start.slice(0,10))} · {r.start.slice(11,16)}</small></div></div>)}</div>:<p className="ft-term-empty">{status.upcoming===null?"Kalendar nije dostupan.":"Nema planiranih termina."}</p>}
        </Panel>
        <p className="ft-term-caption">Za zajedničko računalo koristi vlastiti račun i odjavi se nakon unosa. Podaci se ne prikazuju bez prijave.</p>
      </aside>
    </div>
    {selectedGroup&&<TerminalDialog key={selectedGroup.id} title={selectedGroup.label} icon={selectedGroup.icon} close={close}>
      <div className="ft-term-choices">{selectedGroup.choices.map(a=><Link className={"ft-term-action "+(a.tone||"")} key={a.id} to={a.to}><FireTrackIcon name={a.icon} size={28}/><span>{a.label}</span><FireTrackIcon name="chevron" size={18}/></Link>)}</div>
    </TerminalDialog>}
    {selection==="presence"&&<TerminalDialog key="presence" title="Ulazak u spremište" icon="building" busy={busy} close={close}>
      {!canCheck?<p className="ft-term-empty">{!mayEdit(session,"terminal")?"Imaš samo pravo pregleda terminala.":isSuperAdmin?"Prijavi se osobnim računom povezanim s članom za evidentiranje dolaska i odlaska.":"Za osobni unos administrator mora povezati račun s članom."}</p>:<>
        <div className="ft-term-presence-line"><span className={"ft-term-dot "+(inside?"inside":"")}/><strong>{!readyBy.terminalPresence?"Stanje se učitava ili nije dostupno.":inside?"Tvoj dolazak je evidentiran":"Nemaš otvoren dolazak"}</strong></div>
        <label className="ft-term-reason">Razlog / napomena (neobavezno)<input maxLength={200} disabled={busy} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Npr. rad u spremištu"/></label>
        {notice&&!notice.ok&&<p role="alert" className="ft-term-warning">{notice.text}</p>}
        <div className="ft-term-presence-buttons"><button type="button" className="arrival" disabled={busy||!readyBy.terminalPresence||inside} onClick={()=>check(true)}><FireTrackIcon name="building" size={26}/> Evidentiraj dolazak</button><button type="button" className="departure" disabled={busy||!readyBy.terminalPresence||!inside} onClick={()=>check(false)}><FireTrackIcon name="logout" size={26}/> Evidentiraj odlazak</button></div>
      </>}
      <p className="ft-term-caption">Broj prisutnih prikazuje evidentirane dolaske bez odlaska, ne stvarno stanje na terenu.</p>
      {role==="admin"&&<><button type="button" className="ft-term-history-toggle" onClick={()=>setHistory(v=>!v)}>{history?"Sakrij":"Prikaži"} zadnjih 20 zapisa</button>{history&&<PresenceHistory key={scope} orgId={orgId}/>}</>}
    </TerminalDialog>}
  </main>;
}
