import {useEffect,useRef,useState} from "react";
import {Link} from "react-router-dom";
import {doc,onSnapshot,setDoc,serverTimestamp} from "firebase/firestore";
import {db} from "../lib/firebase";
import useActiveOrg from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import {useMemberView} from "../components/MemberView";
import {useCommunication} from "../components/CommunicationCenter";
import FireTrackIcon from "../components/FireTrackIcon";
import {mayView} from "./permissionsUtils";
import {canRecordPresence,terminalSnapshot} from "./terminalUtils";
import {recordTerminalPresence} from "../services/terminal";
import {memberShortcuts,normalizeHomePreferences,moveShortcut,MAX_SHORTCUTS,HOME_CARDS,canAddEvent} from "./memberHomeUtils";
import {personalStatistics,durationLabel} from "./profileUtils";
import {eventStart} from "./insightsUtils";
import {memberTimeMap} from "./dogadajiUtils";
import {PwaInstall} from "../pwa/PwaProvider";
import {formatCalendarDate} from "./calendarDates";
import {isOpenTask} from "./planningUtils";

const cardLabels={tasks:"Moji zadaci",statistics:"Moja statistika",activities:"Aktivnosti",notices:"Obavijesti društva"};
function Dialog({title,close,children}){
 const ref=useRef(null);
 useEffect(()=>{const dialog=ref.current;dialog.showModal();return()=>{if(dialog.open)dialog.close();};},[]);
 return <dialog ref={ref} className="ft-member-dialog" aria-label={title} onCancel={e=>{e.preventDefault();close();}}><header><h2>{title}</h2><button autoFocus type="button" onClick={close} aria-label="Zatvori">×</button></header>{children}</dialog>;
}
export default function MemberHome(){
 const session=useActiveOrg(),{orgId,orgName,clanId,user}=session;
 const {canFull,setFull}=useMemberView(),communication=useCommunication();
 const base="/app/"+encodeURIComponent(orgId);
 const available=memberShortcuts(session);
 const {data,readyBy}=useBookData(orgId,["terminalPresence","dogadaji","zadaci","kalendar"]);
 const [settings,setSettings]=useState({status:"loading",value:null}),[draft,setDraft]=useState(null),[selection,setSelection]=useState(null),[reason,setReason]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
 const ref=doc(db,"orgs",orgId,"memberHomePreferences",user.uid);
 useEffect(()=>onSnapshot(ref,{includeMetadataChanges:true},snap=>{
   if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)setSettings({status:"ready",value:snap.data()||null});
 },()=>setSettings({status:"error",value:null})),[orgId,user.uid]);
 const prefs=normalizeHomePreferences(settings.value,available);
 const tiles=prefs.shortcuts.map(id=>available.find(a=>a.id===id)).filter(Boolean);
 const selected=available.find(a=>a.id===selection);
 const presence=canRecordPresence(session);
 const inside=data.terminalPresence.some(r=>r.id===clanId&&r.inside===true);
 const add=canAddEvent(session);
 const year=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Zagreb",year:"numeric"}).format(new Date());
 const stats=readyBy.dogadaji?personalStatistics(data.dogadaji,clanId,year):null;
 const recent=stats?.rows.slice().sort((a,b)=>Number(eventStart(b))-Number(eventStart(a))).slice(0,2)||[];
 const upcoming=terminalSnapshot({kalendar:data.kalendar},{kalendar:readyBy.kalendar}).upcoming?.[0];
 const tasks=readyBy.zadaci?data.zadaci.filter(t=>clanId&&t.assigneeId===clanId&&isOpenTask(t)).length:null;
 const name=(session.fullName||user.displayName||"").trim().split(/\s+/)[0];
 const close=()=>{if(!busy){setSelection(null);setDraft(null);setReason("");}};
 const edit=()=>{setNotice("");setDraft({shortcuts:[...prefs.shortcuts],cards:[...prefs.cards]});};
 async function save(){
   if(busy||!draft||settings.status!=="ready")return;
   setBusy(true);setNotice("");
   try{await setDoc(ref,{...normalizeHomePreferences(draft,available),updatedAt:serverTimestamp()});setDraft(null);setNotice("Raspored je spremljen.");}
   catch{setNotice("Raspored nije spremljen. Pokušaj ponovno ili provjeri sigurnosna pravila.");}finally{setBusy(false);}
 }
 async function record(next){
   if(busy||!presence||!readyBy.terminalPresence)return;
   setBusy(true);setNotice("");
   try{await recordTerminalPresence(db,session,next,reason);setNotice(next?"Dolazak je evidentiran.":"Odlazak je evidentiran.");setSelection(null);setReason("");}
   catch(e){setNotice(e.message||"Unos nije uspio.");}finally{setBusy(false);}
 }
 const row=(icon,label,detail,to)=><Link className="ft-member-row" to={to}><FireTrackIcon name={icon} size={20}/><strong>{label}</strong><small>{detail}</small><FireTrackIcon name="chevron"/></Link>;
 return <div className="ft-member-home">
  <header className="ft-member-greeting"><h1>{name?"Pozdrav, "+name+"!":"Dobro došao/la!"}</h1><p>{orgName}</p></header>
  {(presence||add)&&<button type="button" className="ft-member-hero" onClick={()=>{setSelection("presence");setNotice("");}}><FireTrackIcon name="building" size={32}/><span><strong>Ulazak u vatrogasni dom</strong><small>{presence&&readyBy.terminalPresence?(inside?"Dolazak je evidentiran":"Dolazak / odlazak"):"Evidentiraj aktivnost"}</small></span><FireTrackIcon name="chevron" size={22}/></button>}
  {notice&&<p role="status" className="ft-member-notice">{notice}</p>}
  <section><div className="ft-member-section-head"><h2>Brzi pristup</h2><button type="button" disabled={settings.status!=="ready"} onClick={edit}><FireTrackIcon name="settings"/> Prilagodi</button></div>
  {settings.status==="error"&&<p className="ft-member-notice">Osobni raspored nije dostupan. Prikazani su zadani prečaci.</p>}
  <div className="ft-member-tiles">{tiles.map(tile=>{
   const content=<><FireTrackIcon name={tile.icon} size={28}/><strong>{tile.label}</strong></>;
   return tile.choices?<button type="button" className={"ft-member-tile "+(tile.tone||"")} key={tile.id} onClick={()=>setSelection(tile.id)}>{content}</button>:<Link className={"ft-member-tile "+(tile.tone||"")} key={tile.id} to={tile.to}>{content}</Link>;
  })}{tiles.length<MAX_SHORTCUTS&&<button type="button" className="ft-member-tile add" disabled={settings.status!=="ready"} onClick={edit}><FireTrackIcon name="plus" size={28}/><strong>Dodaj prečac</strong></button>}</div></section>
  {(prefs.cards.includes("tasks")&&mayView(session,"zadaci")||prefs.cards.includes("statistics"))&&<section className="ft-member-card">
   {prefs.cards.includes("tasks")&&mayView(session,"zadaci")&&row("clipboard","Moji zadaci",tasks===null?"—":tasks+" otvorenih",base+"/zadaci?moji=1")}
   {prefs.cards.includes("statistics")&&row("chart","Moja statistika",stats?stats.interventions+" interv. · "+durationLabel(stats.minutes):"—","/moj-profil")}
  </section>}
  {prefs.cards.includes("activities")&&<section className="ft-member-card"><div className="ft-member-section-head"><h2>Aktivnosti</h2>{mayView(session,"kalendar")&&<Link to={base+"/kalendar"}>Kalendar →</Link>}</div>
    {upcoming&&<Link className="ft-member-row" to={base+"/kalendar"}><FireTrackIcon name="calendar"/><span><strong>{upcoming.title}</strong><small>{formatCalendarDate(upcoming.start.slice(0,10))} · {upcoming.start.slice(11,16)}</small></span><FireTrackIcon name="chevron"/></Link>}
    {recent.map(e=><Link className="ft-member-row" key={e.id} to={base+"/dogadaji?dogadaj="+encodeURIComponent(e.id)}><FireTrackIcon name="checkbook"/><span><strong>{e.naziv||"Aktivnost"}</strong><small>{formatCalendarDate(e._day||eventStart(e))}{memberTimeMap(e).has(clanId)?" · "+durationLabel(memberTimeMap(e).get(clanId)):""}</small></span><FireTrackIcon name="chevron"/></Link>)}
    {!upcoming&&!recent.length&&<p className="ft-member-muted">Nema dostupnih aktivnosti.</p>}
    {add&&<div className="ft-member-section-head"><span/><Link to={base+"/dogadaji?novi=1"}>+ Dodaj aktivnost</Link></div>}
  </section>}
  {prefs.cards.includes("notices")&&<section className="ft-member-card">{row("megaphone","Obavijesti društva",communication.ready?communication.unread+" novih":"—",base+"/obavijesti")}</section>}
  <PwaInstall/>
  {canFull&&<button type="button" className="ft-member-full" onClick={()=>setFull(true)}><FireTrackIcon name="monitor"/> Otvori puni prikaz <FireTrackIcon name="chevron"/></button>}
  {draft&&<Dialog title="Prilagodi početnu" close={close}><p>Odaberi do šest prečaca. Dostupne su samo funkcije za koje imaš ovlasti.</p>
   <div className="ft-member-settings">{draft.shortcuts.map((id,i)=><div key={id}><strong>{available.find(a=>a.id===id)?.label||id}</strong><button type="button" aria-label="Pomakni gore" disabled={i===0||busy} onClick={()=>setDraft(d=>({...d,shortcuts:moveShortcut(d.shortcuts,i,i-1)}))}>↑</button><button type="button" aria-label="Pomakni dolje" disabled={i===draft.shortcuts.length-1||busy} onClick={()=>setDraft(d=>({...d,shortcuts:moveShortcut(d.shortcuts,i,i+1)}))}>↓</button><button type="button" aria-label="Ukloni prečac" disabled={busy} onClick={()=>setDraft(d=>({...d,shortcuts:d.shortcuts.filter(k=>k!==id)}))}>×</button></div>)}</div>
   <label>Dodaj funkciju<select value="" disabled={draft.shortcuts.length>=MAX_SHORTCUTS||busy} onChange={e=>{if(e.target.value)setDraft(d=>({...d,shortcuts:[...d.shortcuts,e.target.value]}));}}><option value="">Odaberi prečac…</option>{available.filter(a=>!draft.shortcuts.includes(a.id)).map(a=><option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
   <h3>Kartice ispod prečaca</h3>{HOME_CARDS.map(id=><label className="ft-member-check" key={id}><input type="checkbox" checked={draft.cards.includes(id)} disabled={busy} onChange={e=>setDraft(d=>({...d,cards:e.target.checked?[...d.cards,id]:d.cards.filter(k=>k!==id)}))}/>{cardLabels[id]}</label>)}
   {notice&&<p role="alert">{notice}</p>}<footer><button disabled={busy} onClick={()=>setDraft(normalizeHomePreferences(null,available))}>Zadani raspored</button><button disabled={busy} className="primary" onClick={save}>Spremi</button></footer>
  </Dialog>}
  {selected?.choices&&<Dialog title={selected.label} close={close}>{selected.choices.map(a=><Link key={a.id} className="ft-member-choice" to={a.to}><FireTrackIcon name={a.icon} size={22}/>{a.label}<FireTrackIcon name="chevron"/></Link>)}</Dialog>}
  {selection==="presence"&&<Dialog title="Vatrogasni dom" close={close}>
   {presence&&<><label>Razlog (neobavezno)<input value={reason} maxLength={200} onChange={e=>setReason(e.target.value)}/></label><button className="ft-member-choice primary" disabled={busy||!readyBy.terminalPresence} onClick={()=>record(!inside)}>{inside?"Evidentiraj odlazak":"Evidentiraj dolazak"}</button></>}
   {add&&<Link className="ft-member-choice" to={base+"/dogadaji?novi=1&novaVrsta=houseEntry"}>Dodaj aktivnost u domu <FireTrackIcon name="chevron"/></Link>}
   {notice&&<p role="alert">{notice}</p>}
  </Dialog>}
 </div>;
}
