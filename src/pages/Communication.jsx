import {useEffect,useState} from "react";
import {Link,useSearchParams} from "react-router-dom";
import {doc,onSnapshot} from "firebase/firestore";
import {db} from "../lib/firebase";
import useActiveOrg from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import {mayView,mayEdit,mayDelete} from "./permissionsUtils";
import {BOARD_EMPTY,SETTINGS_EMPTY,SETTINGS_FIELDS,NOTICE_TYPES,boardRows} from "./communicationUtils";
import {saveAnnouncement,deleteAnnouncement,saveOrgSettings} from "../services/communication";
import {InsightHeader,Panel,Notice,Empty,Tone} from "../components/InsightUI";
import {useCommunication} from "../components/CommunicationCenter";
import FireTrackIcon from "../components/FireTrackIcon";
import OperationalNoticeSettings from "../components/OperationalNoticeSettings";
import PushSettings from "../pwa/PushSettings";
import "./Communication.css";
const date=v=>v?.toDate?.().toLocaleString("hr-HR",{dateStyle:"medium",timeStyle:"short"})||"";
const errText=e=>e?.code==="permission-denied"?"Nemaš dozvolu ili su podaci promijenjeni.":e?.message||"Radnja nije uspjela.";

export function AnnouncementBoard(){
  const session=useActiveOrg(),{data,ready,error}=useBookData(session.orgId,["oglasnaPloca"]);
  const canEdit=mayEdit(session,"oglasnaPloca"),canDelete=mayDelete(session,"oglasnaPloca");
  const [params]=useSearchParams(),selected=params.get("objava");
  const [archive,setArchive]=useState(false),[search,setSearch]=useState(""),[edit,setEdit]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(null);
  const {rows:notifications,ready:receiptsReady,mark}=useCommunication();
  const items=boardRows(data.oglasnaPloca,archive).filter(r=>!search||((r.title||"")+" "+(r.body||"")).toLocaleLowerCase("hr").includes(search.toLocaleLowerCase("hr")));
  useEffect(()=>{if(selected&&ready){const target=data.oglasnaPloca.find(r=>r.id===selected);if(target){setArchive(!!target.archived);setSearch("");}}},[selected,ready]);
  useEffect(()=>{if(selected&&receiptsReady){const match=notifications.find(r=>r.kind==="board"&&r.to.endsWith("objava="+encodeURIComponent(selected)));if(match&&!match.read)void mark([match.key]).catch(()=>{});}},[selected,receiptsReady,notifications.find(r=>r.kind==="board"&&r.to.endsWith("objava="+encodeURIComponent(selected)))?.key]);
  useEffect(()=>{if(selected&&ready)document.getElementById("fc-board-"+selected)?.scrollIntoView({block:"nearest"});},[selected,ready,archive]);
  async function run(fn,ok){if(busy)return;setBusy(true);setNotice(null);try{await fn();setNotice({text:ok});return true;}catch(e){setNotice({error:true,text:errText(e)});return false;}finally{setBusy(false);}}
  const change=(k,value)=>setEdit(e=>({...e,form:{...e.form,[k]:value}}));
  const open=(record=null)=>{setNotice(null);setEdit({original:record,form:record?{...record}:{...BOARD_EMPTY}});};
  async function submit(e){e.preventDefault();if(await run(()=>saveAnnouncement(db,session,edit.form,edit.original),edit.original?"Objava je spremljena.":"Objava je objavljena.")){setEdit(null);setArchive(false);}}
  return <div className="ft-insights fc-page"><InsightHeader title="Oglasna ploča" subtitle="Interne obavijesti i važne informacije društva.">{canEdit&&<button className="fi-primary" disabled={busy||!ready} onClick={()=>open()}><FireTrackIcon name="plus"/> Nova objava</button>}</InsightHeader>
  {notice&&<Notice error={notice.error}>{notice.text}</Notice>}
  {edit&&<Panel title={edit.original?"Uredi objavu":"Nova objava"}><form className="fc-form" onSubmit={submit}>
    <label>Naslov *<input autoFocus required maxLength={120} value={edit.form.title} onChange={e=>change("title",e.target.value)}/></label>
    <label>Tekst objave *<textarea rows={5} required maxLength={4000} value={edit.form.body} onChange={e=>change("body",e.target.value)}/></label>
    <div className="fc-form-grid"><label>Važnost<select value={edit.form.priority} onChange={e=>change("priority",e.target.value)}><option value="normal">Obična</option><option value="important">Važna</option></select></label><label className="fc-check"><input type="checkbox" checked={edit.form.pinned} onChange={e=>change("pinned",e.target.checked)}/> Prikvači na vrh</label></div>
    {!edit.original&&<label className="fc-check"><input type="checkbox" checked={edit.form.notify} onChange={e=>change("notify",e.target.checked)}/> Pošalji push korisnicima koji su uključili obavijesti s oglasne ploče</label>}
    <div className="fc-actions"><button type="submit" className="fi-primary" disabled={busy}>{edit.original?"Spremi":"Objavi"}</button><button type="button" className="fi-quiet" onClick={()=>setEdit(null)} disabled={busy}>Odustani</button></div>
  </form></Panel>}
  <Panel title="Objave" action={<div className="fc-actions"><button className={!archive?"fi-selected":"fi-quiet"} onClick={()=>setArchive(false)}>Aktivne</button><button className={archive?"fi-selected":"fi-quiet"} onClick={()=>setArchive(true)}>Arhiva</button></div>}>
    <div className="fc-body"><input type="search" className="fc-search" placeholder="Pretraži objave…" aria-label="Pretraži objave" value={search} onChange={e=>setSearch(e.target.value)}/>
    {error?<Notice error>{error}</Notice>:!ready?<Empty>Učitavanje objava…</Empty>:!items.length?<Empty>Nema objava za prikaz.</Empty>:items.map(r=><article id={"fc-board-"+r.id} className={"fc-announcement"+(r.priority==="important"?" fc-important":"")+(r.id===selected?" fc-selected":"")} key={r.id}>
      <div className="fc-row"><FireTrackIcon name={r.priority==="important"?"warning":"megaphone"} size={22}/><div><div className="fc-tags">{r.priority==="important"&&<Tone code="expired">Važno</Tone>}{r.pinned&&<Tone code="blue">Prikvačeno</Tone>}<small>{date(r.createdAt)}{r.revision>1?" · Uređeno "+date(r.updatedAt):""}</small></div><h3>{r.title}</h3></div></div><p>{r.body}</p>
      {(canEdit||canDelete)&&<div className="fc-actions">{canEdit&&<><button className="fi-quiet" disabled={busy} onClick={()=>open(r)}>Uredi</button><button className="fi-quiet" disabled={busy} onClick={()=>run(()=>saveAnnouncement(db,session,{...r,archived:!r.archived},r),r.archived?"Objava je vraćena.":"Objava je arhivirana.")}>{r.archived?"Vrati iz arhive":"Arhiviraj"}</button></>}{canDelete&&<button className="fi-danger" disabled={busy} onClick={()=>{if(window.confirm("Trajno obrisati ovu objavu?"))void run(()=>deleteAnnouncement(db,session,r),"Objava je obrisana.");}}>Obriši</button>}</div>}
    </article>)}</div>
  </Panel></div>;
}

export function NotificationCenter(){
  const session=useActiveOrg(),{rows,mark,unread,ready,sourceReady,error}=useCommunication();
  const [tab,setTab]=useState("unread"),[category,setCategory]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const filtered=rows.filter(r=>(tab==="all"||!r.read)&&(!category||r.kind===category));
  async function markRows(keys){setBusy(true);setMessage("");try{await mark(keys);}catch(e){setMessage(errText(e));}finally{setBusy(false);}}
  return <div className="ft-insights fc-page"><InsightHeader title="Centar obavijesti" subtitle="Objave, tvoji zadaci, nadolazeći termini i rokovi dostupnih evidencija.">{mayView(session,"oglasnaPloca")&&<Link className="fi-btn fi-quiet" to={"/app/"+session.orgId+"/oglasna-ploca"}>Oglasna ploča</Link>}</InsightHeader>
    <PushSettings/>{error&&<Notice error>{error}</Notice>}{message&&<Notice error>{message}</Notice>}
    <Panel title={ready?unread+" nepročitanih obavijesti":"Obavijesti"} action={<button className="fi-quiet" disabled={!ready||!sourceReady||busy||!unread} onClick={()=>markRows(rows.filter(r=>!r.read).map(r=>r.key))}>Označi sve pročitanim</button>}>
      <div className="fc-body"><div className="fc-actions"><button className={tab==="unread"?"fi-selected":"fi-quiet"} onClick={()=>setTab("unread")}>Nepročitane</button><button className={tab==="all"?"fi-selected":"fi-quiet"} onClick={()=>setTab("all")}>Sve aktivne</button><select aria-label="Vrsta obavijesti" value={category} onChange={e=>setCategory(e.target.value)}><option value="">Sve vrste</option>{Object.entries(NOTICE_TYPES).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></div>
        {!ready||!sourceReady?<Notice>Dio obavijesti se učitava ili nije dostupan.</Notice>:null}
        {!filtered.length&&ready&&sourceReady?<Empty>Nema obavijesti za ovaj prikaz.</Empty>:filtered.map(r=><article className={"fc-notification"+(!r.read?" fc-unread":"")} key={r.key}><FireTrackIcon name={r.icon} size={22}/><div className="fc-copy"><div className="fc-tags"><small>{NOTICE_TYPES[r.kind]}{r.at?" · "+new Date(r.at).toLocaleDateString("hr-HR"):""}</small>{r.important&&<Tone code="expired">Važno</Tone>}</div><Link to={r.to} onClick={()=>{if(ready&&!r.read)void mark([r.key]).catch(()=>{});}}><strong>{r.title}</strong></Link><p>{r.kind==="board"&&r.detail.length>250?r.detail.slice(0,250)+"…":r.detail}</p></div>{ready&&!r.read&&<button className="fi-quiet" disabled={busy} onClick={()=>markRows([r.key])}>Pročitano</button>}</article>)}
      </div>
    </Panel>
    <p className="fc-muted">Obavijesti su informativne. FireTrack nije sustav za hitno uzbunjivanje.</p>
  </div>;
}

const labels={officialName:"Puni službeni naziv",oib:"OIB društva",address:"Adresa sjedišta",email:"E-mail društva",phone:"Telefon",website:"Web stranica",houseAddress:"Adresa vatrogasnog doma"};
export function SocietySettings(){
  const session=useActiveOrg(),canEdit=mayEdit(session,"postavkeDrustva");
  const [current,setCurrent]=useState(undefined),[form,setForm]=useState(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(null);
  useEffect(()=>{
    let live=true;const stop=onSnapshot(doc(db,"orgs",session.orgId,"postavkeDrustva","main"),{includeMetadataChanges:true},snap=>{
      if(live&&!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)setCurrent(snap.exists()?snap.data():null);
    },()=>{if(live)setNotice({error:true,text:"Postavke društva nisu dostupne."});});
    return()=>{live=false;stop();};
  },[session.orgId,session.user?.uid]);
  const base=form?form.original:current,value=form?.value??{...SETTINGS_EMPTY,...current};
  const set=(key,v)=>setForm(f=>({original:f?f.original:current,value:{...(f?.value||{...SETTINGS_EMPTY,...current}),[key]:v}}));
  async function submit(e){e.preventDefault();if(!canEdit||!form||busy)return;setBusy(true);setNotice(null);try{await saveOrgSettings(db,session,form.value,base);setForm(null);setNotice({text:"Postavke društva su spremljene."});}catch(e){setNotice({error:true,text:errText(e)});}finally{setBusy(false);}}
  return <div className="ft-insights fc-page"><InsightHeader title="Postavke društva" subtitle={session.orgName}/>{notice&&<Notice error={notice.error}>{notice.text}</Notice>}
    <Panel title="Podaci o društvu" subtitle="Službeni kontaktni podaci. Naziv radnog prostora i status društva i dalje se upravljaju u SuperAdminu.">
      {current===undefined?<Empty>Učitavanje postavki…</Empty>:<form className="fc-form" onSubmit={submit}><div className="fc-form-grid">{Object.entries(labels).map(([key,label])=><label key={key}>{label}<input disabled={!canEdit||busy} value={value[key]??""} maxLength={SETTINGS_FIELDS[key]} type={key==="email"?"email":key==="website"?"url":key==="phone"?"tel":"text"} onChange={e=>set(key,e.target.value)}/></label>)}</div>
      <h3>Obavijesti</h3><label className="fc-check"><input type="checkbox" disabled={!canEdit||busy} checked={value.pushEnabled!==false} onChange={e=>set("pushEnabled",e.target.checked)}/> Dopusti slanje push obavijesti za ovo društvo</label><p className="fc-muted">Korisnici sami uključuju obavijesti na svojim uređajima. Isključivanje ove opcije ne uklanja obavijesti unutar aplikacije.</p>
      {canEdit&&<div className="fc-actions"><button className="fi-primary" type="submit" disabled={!form||busy}>Spremi postavke</button>{form&&<button className="fi-quiet" type="button" disabled={busy} onClick={()=>setForm(null)}>Odustani</button>}</div>}</form>}
    </Panel>
    <OperationalNoticeSettings/>
    {session.role==="admin"&&<Panel title="Izvješća i logotip" subtitle="Postojeći logotip DVD-a i postavke PDF-a ostaju sačuvani."><div className="fc-body"><Link className="fi-btn fi-quiet" to={"/app/"+session.orgId+"/postavke-izvjesca"}>Postavke izvješća i logotipa</Link></div></Panel>}
  </div>;
}
