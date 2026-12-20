import {useState,useRef} from "react";
import {useSearchParams} from "react-router-dom";
import {mayEdit,mayDelete} from "./permissionsUtils";
import {useActiveOrg} from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import {IzvjestajiSjednicaAPI} from "../services/db";
import {InsightHeader,Notice,Empty,Panel,Table,PeriodControls,PrintHeader,Metric,printReport,useOrgName,number} from "../components/InsightUI";
import {BookModal,Field,Section} from "../components/BookUI";
import {yearRange,rangeLabel,rangeValid,selectEvents,activityStats,controlRows,controlSummary,currentLoans,deadlineRows,deadlineCounts,DEADLINE_GROUPS,meetingPayload,meetingName,eventVehicleIds} from "./insightsUtils";
import {durationLabel,eventDuration,memberIds,foldText,eventGroupLabel} from "./dogadajiUtils";
import {normalizeCalendarDate,formatCalendarDate} from "./calendarDates";
import {memberName,qtyLabel,csvDownload} from "./evidencijaUtils";
import "./Evidencije.css";

const NAMES=["clanovi","vozila","dogadaji","aktivnosti","aktivnostiKategorije","kontrolnaKnjiga","inventar","skladiste","zaduzenja","posudbe","atesti","izvjestajiSjednica"];
const TYPES=[["activities","Aktivnosti i intervencije"],["members","Rad i sudjelovanje članova"],["vehicles","Angažman vozila"],["equipment","Kontrolna knjiga opreme"],["loans","Trenutno zadužena oprema"],["temporary","Trenutno posuđena oprema"],["deadlines","Rokovi i atesti"]];
const col=(key,label,raw)=>({key,label,raw,render:raw});
const dash=v=>v||"—";
function makeReport(type,data,period,kind,now,onlyAttention){
  const {selected,future,undated}=selectEvents(data.dogadaji,period,data.aktivnostiKategorije,data.aktivnosti,now,kind);
  const {totals,people,vehicles}=activityStats(selected,data.clanovi,data.vozila);
  const m= (label,value)=>({label,value});
  const time=key=>r=>durationLabel(r[key]);
  const date=key=>r=>formatCalendarDate(r[key]);
  const result={title:TYPES.find(([k])=>k===type)[1],period:rangeLabel(period),rows:[],columns:[],metrics:[],note:""};
  if(type==="activities")Object.assign(result,{rows:selected,columns:[col("_day","Datum",date("_day")),col("naziv","Događaj",r=>r.naziv||r.naslov||"Aktivnost"),col("vrstaDogadaja","Skupina",r=>eventGroupLabel(r._kind==="intervention"?"intervention":r._kind==="youth"?"youth":"activity")),col("_category","Kategorija"),col("_activity","Vrsta"),col("lokacija","Lokacija"),col("clanovi","Članovi",r=>memberIds(r).length),col("vozila","Vozila",r=>eventVehicleIds(r).length),col("trajanje","Trajanje",r=>durationLabel(eventDuration(r)))],metrics:[m("Aktivnosti",totals.events),m("Intervencije",totals.intervention),m("Vježbe / obuka",totals.training),m("Podmladak",totals.youth),m("Sati članova",durationLabel(totals.memberMinutes))],note:future.length+" budućih događaja izostavljeno; "+undated+" zapisa u evidenciji nema valjan datum. "+totals.withoutDuration+" događaja nema valjano trajanje."});
  if(type==="members")Object.assign(result,{rows:people,columns:[col("name","Član"),col("role","Uloga"),col("events","Sudjelovanja"),col("interventions","Intervencije"),col("minutes","Vrijeme",time("minutes")),col("withoutTime","Bez upisanog vremena")],metrics:[m("Članovi",people.length),m("Sudjelovanja",totals.participations),m("Evidentirani sati",durationLabel(totals.memberMinutes)),m("Bez vremena",totals.withoutTime)],note:"Sati se računaju samo iz individualno evidentiranog vremena, bez procjena."});
  if(type==="vehicles")Object.assign(result,{rows:vehicles,columns:[col("name","Vozilo"),col("type","Tip"),col("events","Angažmani"),col("interventions","Intervencije"),col("eventMinutes","Trajanje događaja",time("eventMinutes"))],metrics:[m("Vozila",vehicles.length),m("Angažmani",vehicles.reduce((s,v)=>s+v.events,0)),m("Intervencije",vehicles.reduce((s,v)=>s+v.interventions,0))],note:"Trajanje povezanih događaja nije vrijeme vožnje ili rada motora."});
  if(type==="equipment"){
    const rows=controlRows(data.kontrolnaKnjiga,data.inventar,data.clanovi,data.vozila,period),s=controlSummary(rows);
    Object.assign(result,{rows,columns:[col("datum","Datum",date("datum")),col("inv","Inv. broj"),col("oprema","Oprema"),col("vrsta","Vrsta"),col("clan","Član"),col("vozilo","Vozilo"),col("minutes","Trajanje",time("minutes")),col("gorivo","Dodano gorivo (l)"),col("stanje","Stanje")],metrics:[m("Zapisi rada",s.entries),m("Evidentirano trajanje",durationLabel(s.minutes)),m("Dodano gorivo",number(s.fuel)+" l")],note:"Zbroj goriva predstavlja evidentirano dodavanje, ne potrošnju."});
  }
  if(type==="loans"){
    const rows=currentLoans(data.zaduzenja,data.skladiste,data.inventar,data.clanovi,data.vozila);
    Object.assign(result,{period:"Trenutno stanje na "+formatCalendarDate(now),rows,columns:[col("inv","Inv. broj"),col("naziv","Oprema"),col("target","Zaduženik"),col("kolicina","Količina",r=>qtyLabel(r.kolicina)+" "+(r.jedinica||"")),col("datumYMD","Zaduženo",date("datumYMD"))],metrics:[m("Aktivna zaduženja",rows.length)],note:"Prikaz opreme koja u evidenciji nije razdužena."});
  }
  if(type==="temporary"){
    const rows=currentLoans(data.posudbe,data.skladiste,data.inventar,data.clanovi,data.vozila);
    Object.assign(result,{period:"Trenutno stanje na "+formatCalendarDate(now),rows,columns:[col("inv","Inv. broj"),col("naziv","Oprema"),col("target","Primatelj"),col("kolicina","Količina",r=>qtyLabel(r.kolicina)+" "+(r.jedinica||"")),col("datumYMD","Posuđeno",date("datumYMD")),col("planiraniPovrat","Predviđeni povrat",date("planiraniPovrat"))],metrics:[m("Aktivne posudbe",rows.length)],note:"Prikaz privremeno posuđene opreme koja još nije vraćena."});
  }
  if(type==="deadlines"){
    const all=deadlineRows(data.clanovi,data.atesti,data.vozila,now),counts=deadlineCounts(all),rows=onlyAttention?all.filter(r=>r.code!=="valid"):all;
    Object.assign(result,{period:"Trenutno stanje na "+formatCalendarDate(now)+(onlyAttention?" · Rokovi za provjeru":""),rows:rows.map(r=>({...r,id:r.group+":"+r.id})),columns:[col("group","Evidencija",r=>DEADLINE_GROUPS.find(([g])=>g===r.group)?.[1]),col("name","Naziv"),col("detail","Rok"),col("date","Vrijedi do",date("date")),col("label","Status")],metrics:[m("Isteklo",counts.expired),m("Istječe u 30 dana",counts.soon),m("Bez datuma",counts.missing),m("Važeće",counts.valid)]});
  }
  if(["activities","members","vehicles"].includes(type)&&kind)result.period+=" · "+({intervention:"Intervencije",training:"Vježbe i osposobljavanja",other:"Ostale aktivnosti",youth:"Podmladak / mladež"}[kind]);
  return result;
}
function ReportPreview({orgName,report}){
  return <div className="fi-document fi-print-active"><PrintHeader orgName={orgName} title={report.title} period={report.period}/><div className="fi-metrics">{report.metrics.map(m=><Metric key={m.label} {...m}/>)}</div><div className="fi-document-section"><h3>Evidencija</h3><Table columns={report.columns} rows={report.rows}/></div>{report.note&&<p className="fi-document-note">{report.note}</p>}</div>;
}
const blankMeeting=()=>({datumYMD:normalizeCalendarDate(new Date()),naslov:"",mjesto:"",predsjedava:"",zapisnicar:"",prisutniIds:[],dnevniRed:"",zakljucci:""});
function MeetingEditor({record,members,close,save,busy,error}){
  const [form,setForm]=useState(()=>({...blankMeeting(),...record,prisutniIds:Array.isArray(record?.prisutniIds)?record.prisutniIds:[]}));
  const [q,setQ]=useState("");
  const change=(key,value)=>setForm(p=>({...p,[key]:value}));
  const toggle=id=>change("prisutniIds",form.prisutniIds.includes(id)?form.prisutniIds.filter(v=>v!==id):[...form.prisutniIds,id]);
  const candidates=members.filter(c=>form.prisutniIds.includes(c.id)||foldText(memberName(c)).includes(foldText(q)));
  const input=(key,props={})=><input {...props} value={form[key]||""} onChange={e=>change(key,e.target.value)}/>;
  return <BookModal title={record?.id?"Uredi zapisnik":"Novi zapisnik sjednice"} description="Obavezni su datum i naslov sjednice." close={close} submit={e=>{e.preventDefault();save(form);}} busy={busy} error={error} wide disableSave={!form.naslov?.trim()||!form.datumYMD}>
    <Section title="Osnovni podaci"><div className="bk-fields"><Field label="Naslov sjednice" required wide>{input("naslov",{required:true})}</Field><Field label="Datum" required>{input("datumYMD",{type:"date",required:true})}</Field><Field label="Mjesto">{input("mjesto")}</Field><Field label="Predsjedava">{input("predsjedava",{list:"meeting-members"})}</Field><Field label="Zapisničar">{input("zapisnicar",{list:"meeting-members"})}</Field><datalist id="meeting-members">{members.map(c=><option key={c.id} value={memberName(c)}/>)}</datalist></div></Section>
    <Section title={"Prisutni članovi ("+form.prisutniIds.length+")"}><input type="search" aria-label="Pretraži članove" placeholder="Pretraži članove…" value={q} onChange={e=>setQ(e.target.value)}/><div className="fi-checklist">{candidates.map(c=><label key={c.id}><input type="checkbox" checked={form.prisutniIds.includes(c.id)} onChange={()=>toggle(c.id)}/>{memberName(c)}</label>)}{form.prisutniIds.filter(id=>!members.some(c=>c.id===id)).map(id=><label key={id}><input type="checkbox" checked onChange={()=>toggle(id)}/>{meetingName(record||{},id,members)}</label>)}</div></Section>
    <Section title="Sadržaj zapisnika"><Field label="Dnevni red"><textarea rows={5} value={form.dnevniRed||""} onChange={e=>change("dnevniRed",e.target.value)}/></Field><Field label="Zaključci"><textarea rows={6} value={form.zakljucci||""} onChange={e=>change("zakljucci",e.target.value)}/></Field></Section>
  </BookModal>;
}
function MeetingPreview({record,members,orgName}){
  return <div className="fi-document fi-print-active"><PrintHeader orgName={orgName} title={record.naslov} period={formatCalendarDate(record.datumYMD)}/><dl className="fi-details"><dt>Mjesto</dt><dd>{dash(record.mjesto)}</dd><dt>Predsjedava</dt><dd>{dash(record.predsjedava)}</dd><dt>Zapisničar</dt><dd>{dash(record.zapisnicar)}</dd><dt>Prisutni</dt><dd>{(record.prisutniIds||[]).map(id=>meetingName(record,id,members)).join(", ")||"—"}</dd></dl><div className="fi-document-section"><h3>Dnevni red</h3><p className="fi-prewrap">{dash(record.dnevniRed)}</p></div><div className="fi-document-section"><h3>Zaključci</h3><p className="fi-prewrap">{dash(record.zakljucci)}</p></div><div className="fi-signatures"><span>Predsjedava: __________________</span><span>Zapisničar: __________________</span></div></div>;
}
function Workspace({orgId}){
  const session=useActiveOrg(),canEdit=mayEdit(session,"izvjestajiSjednica"),canDelete=mayDelete(session,"izvjestajiSjednica");
  const {data,readyBy,error}=useBookData(orgId,NAMES),name=useOrgName(orgId),now=new Date();
  const [params]=useSearchParams();
  const [tab,setTab]=useState(params.get("tab")==="sjednice"?"meetings":"reports");
  const [type,setType]=useState("activities"),[period,setPeriod]=useState(yearRange(now.getFullYear())),[kind,setKind]=useState(""),[attention,setAttention]=useState(true);
  const [q,setQ]=useState(""),[selectedId,setSelectedId]=useState(""),[editor,setEditor]=useState(null),[busy,setBusy]=useState(false),[writeError,setWriteError]=useState("");
  const gate=useRef(false);
  const meetingsReady=readyBy.izvjestajiSjednica&&readyBy.clanovi;
  const reportCollections=({activities:["dogadaji","aktivnosti","aktivnostiKategorije","clanovi","vozila"],members:["dogadaji","aktivnosti","aktivnostiKategorije","clanovi","vozila"],vehicles:["dogadaji","aktivnosti","aktivnostiKategorije","clanovi","vozila"],equipment:["kontrolnaKnjiga","inventar","clanovi","vozila"],loans:["zaduzenja","inventar","skladiste","clanovi","vozila"],temporary:["posudbe","inventar","skladiste","clanovi","vozila"],deadlines:["atesti","clanovi","vozila"]})[type];
  const reportDataReady=reportCollections.every(n=>readyBy[n]);
  const reportReady=reportDataReady&&(["loans","temporary","deadlines"].includes(type)||rangeValid(period));
  const report=reportReady?makeReport(type,data,period,kind,now,attention):null;
  const meetings=data.izvjestajiSjednica.filter(r=>foldText([r.naslov,r.mjesto,r.datumYMD,r.predsjedava,r.zapisnicar].join(" ")).includes(foldText(q))).sort((a,b)=>String(b.datumYMD||"").localeCompare(String(a.datumYMD||"")));
  const selected=data.izvjestajiSjednica.find(r=>r.id===selectedId);
  async function save(form){
    if(gate.current||!meetingsReady)return;gate.current=true;setBusy(true);setWriteError("");
    try{const payload=meetingPayload(form,data.clanovi,orgId,editor.record||{});if(editor.record?.id){await IzvjestajiSjednicaAPI.update(orgId,editor.record.id,payload);setSelectedId(editor.record.id);}else await IzvjestajiSjednicaAPI.create(orgId,payload);setEditor(null);}
    catch(e){setWriteError(e.message||"Spremanje nije uspjelo.");}finally{gate.current=false;setBusy(false);}
  }
  async function remove(r){
    if(gate.current||!window.confirm("Trajno obrisati zapisnik „"+r.naslov+"”?"))return;gate.current=true;setBusy(true);setWriteError("");
    try{await IzvjestajiSjednicaAPI.remove(orgId,r.id);if(selectedId===r.id)setSelectedId("");}catch{setWriteError("Brisanje zapisnika nije uspjelo.");}finally{gate.current=false;setBusy(false);}
  }
  const exportReport=()=>csvDownload("firetrack-"+type+".csv",report.rows.map(r=>Object.fromEntries(report.columns.map(c=>[c.label,c.raw?c.raw(r):r[c.key]??""]))));
  return <div className="ft-insights ft-books">
    <InsightHeader title="Izvještaji" subtitle="Izvještaji rada društva i zapisnici sjednica"/>
    <div className="fi-tabs"><button className={tab==="reports"?"fi-selected":"fi-quiet"} onClick={()=>setTab("reports")}>Izvještaji rada</button><button className={tab==="meetings"?"fi-selected":"fi-quiet"} onClick={()=>setTab("meetings")}>Zapisnici sjednica</button></div>
    {error&&<Notice error>{error}</Notice>}{writeError&&!editor&&<Notice error>{writeError}</Notice>}
    {tab==="reports"?<>
      <Panel title="Izradi izvještaj"><div className="fi-toolrow"><label><span>Vrsta izvještaja</span><select value={type} onChange={e=>setType(e.target.value)}>{TYPES.map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></label><div className="fi-actions"><button className="fi-quiet" disabled={!report?.rows.length} onClick={exportReport}>Izvoz CSV</button><button className="fi-primary" disabled={!report} onClick={printReport}>Ispis / spremi PDF</button></div></div>
      {["loans","temporary","deadlines"].includes(type)?<div className="fi-toolrow">{type==="deadlines"?<label className="fi-inline-check"><input type="checkbox" checked={attention} onChange={e=>setAttention(e.target.checked)}/> Samo istekli, uskoro istječu i nedostajući rokovi</label>:<span>Prikazuje se trenutno stanje, ne povijesni datum.</span>}</div>:<PeriodControls period={period} onChange={setPeriod} kind={kind} onKind={type==="equipment"?undefined:setKind} now={now}/>}</Panel>
      {report?<ReportPreview orgName={name} report={report}/>:<Notice>{!reportDataReady?"Evidencije se učitavaju ili nisu dostupne.":"Ispravi datume odabranog razdoblja."}</Notice>}
    </>:<>
      <Panel title="Zapisnici sjednica" subtitle={meetingsReady?meetings.length+" zapisa":"Učitavanje…"} action={<button className="fi-primary" disabled={!canEdit||!meetingsReady||busy} onClick={()=>{setWriteError("");setEditor({record:null});}}>+ Novi zapisnik</button>}>
        <div className="fi-toolrow"><input type="search" placeholder="Pretraži zapisnike…" aria-label="Pretraži zapisnike" value={q} onChange={e=>setQ(e.target.value)}/></div>
        {!meetingsReady?<Empty>Podaci nisu dostupni.</Empty>:!meetings.length?<Empty>Nema zapisnika za ovaj prikaz.</Empty>:meetings.map(r=><div className="fi-list-row fi-meeting-row" key={r.id}><div className="fi-row-main"><strong>{r.naslov}</strong><small>{formatCalendarDate(r.datumYMD)} · {r.mjesto||"Bez mjesta"} · {(r.prisutniIds||[]).length} prisutnih</small></div><div className="fi-actions"><button className={selectedId===r.id?"fi-selected":"fi-quiet"} onClick={()=>setSelectedId(r.id)}>Pregled</button><button className="fi-quiet" disabled={!canEdit||busy} onClick={()=>{setWriteError("");setEditor({record:r});}}>Uredi</button><button className="fi-danger" disabled={!canDelete||busy} onClick={()=>remove(r)}>Obriši</button></div></div>)}
      </Panel>
      {selected&&meetingsReady&&<><div className="fi-actions fi-no-print"><button className="fi-primary" onClick={printReport}>Ispis / spremi PDF zapisnika</button><button className="fi-quiet" onClick={()=>setSelectedId("")}>Zatvori pregled</button></div><MeetingPreview record={selected} members={data.clanovi} orgName={name}/></>}
      {editor&&<MeetingEditor record={editor.record} members={data.clanovi} close={()=>{if(!busy){setEditor(null);setWriteError("");}}} save={save} busy={busy} error={writeError}/>}
    </>}
  </div>;
}
export default function IzvjestajiSjednica(){const {orgId}=useActiveOrg();return orgId?<Workspace key={orgId} orgId={orgId}/>:<div className="ft-insights"><Notice>Učitavanje društva…</Notice></div>;}
