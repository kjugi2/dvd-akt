import {useState} from "react";
import {Link} from "react-router-dom";
import {useActiveOrg} from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import {ActionLink,Panel,Notice,Empty,Metric,Tone,DeadlineBadge,MonthChart,useOrgName} from "../components/InsightUI";
import {orgRoute,yearRange,selectEvents,activityStats,monthSeries,deadlineRows,deadlineCounts,currentLoans,DEADLINE_GROUPS} from "./insightsUtils";
import {formatCalendarDate} from "./calendarDates";
import {durationLabel} from "./dogadajiUtils";
import {qtyLabel,inventoryNumber,normalizeInv} from "./evidencijaUtils";

const NAMES=["clanovi","vozila","dogadaji","aktivnostiKategorije","aktivnosti","atesti","inventar","skladiste","zaduzenja"];
function Dashboard({orgId}){
  const {data,ready,error}=useBookData(orgId,NAMES);
  const name=useOrgName(orgId),now=new Date(),year=now.getFullYear(),period=yearRange(year);
  const [group,setGroup]=useState(""),[status,setStatus]=useState("attention"),[showAll,setShowAll]=useState(false);
  const {selected,future}=selectEvents(data.dogadaji,period,data.aktivnostiKategorije,data.aktivnosti,now);
  const stats=activityStats(selected,data.clanovi,data.vozila).totals;
  const deadlines=deadlineRows(data.clanovi,data.atesti,data.vozila,now),counts=deadlineCounts(deadlines);
  const alerts=deadlines.filter(r=>(!group||r.group===group)&&(status==="attention"?["expired","soon"].includes(r.code):r.code===status));
  const loans=currentLoans(data.zaduzenja,data.skladiste,data.inventar,data.clanovi,data.vozila);
  const unlinkedAssignments=data.inventar.filter(a=>a.status==="Zaduženo"&&!loans.some(l=>l.inventarId===a.id||(normalizeInv(inventoryNumber(a))&&normalizeInv(l.inv)===normalizeInv(inventoryNumber(a)))));
  const val=v=>ready?v:"—";
  const recent=selectEvents(data.dogadaji,{},data.aktivnostiKategorije,data.aktivnosti,now).selected;
  const upcoming=selectEvents(data.dogadaji,{},data.aktivnostiKategorije,data.aktivnosti,now).future;
  const go=(path,params)=>orgRoute(orgId,path,params);
  const statsLink=vrsta=>go("statistika",{godina:year,vrsta});
  const listEvent=e=><Link className="fi-list-row" key={e.id} to={go("dogadaji",{dogadaj:e.id})}><div className="fi-row-main"><strong>{e.naziv||e.naslov||"Aktivnost"}</strong><small>{e._activity==="Bez vrste"?e._category:e._activity}{e.lokacija?" · "+e.lokacija:""}</small></div><div className="fi-row-side"><Tone code={e._kind==="intervention"?"red":e._kind==="training"?"blue":"neutral"}>{e._kind==="intervention"?"Intervencija":e._kind==="training"?"Vježba / obuka":"Aktivnost"}</Tone><small>{formatCalendarDate(e._day)}</small></div></Link>;
  return <div className="ft-insights">
    <div className="fi-hero"><div><h2>{name}</h2><p>{now.toLocaleDateString("hr-HR",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</p></div><ActionLink org={orgId} path="dogadaji" params={{novi:1}} primary>+ Dodaj aktivnost</ActionLink></div>
    <div className="fi-quick">{[["inventura","Inventura"],["knjiga-zaduzenja","Knjiga zaduženja"],["kontrolna-knjiga","Kontrolna knjiga"],["izvjestaji-sjednica","Izradi izvještaj"]].map(([path,label])=><ActionLink key={path} org={orgId} path={path}>{label} →</ActionLink>)}</div>
    {error?<Notice error>{error}. Dio podataka trenutno nije dostupan.</Notice>:!ready?<Notice>Učitavanje evidencija društva…</Notice>:null}
    <div className="fi-metrics">
      <Metric label="Intervencije" value={val(stats.intervention)} detail={year+". godina"} tone="red" to={statsLink("intervention")}/>
      <Metric label="Ostale aktivnosti" value={val(stats.training+stats.other)} detail={ready?stats.training+" vježbi i osposobljavanja":"Ova godina"} tone="blue" to={statsLink("")}/>
      <Metric label="Evidentirani sati članova" value={val(durationLabel(stats.memberMinutes))} detail={ready?stats.participations+" sudjelovanja":"Ova godina"} to={statsLink("")}/>
      <Metric label="Operativna vozila" value={val(data.vozila.filter(v=>v.status==="Operativno").length+" / "+data.vozila.length)} detail="Prema statusu u evidenciji" tone="green" to={go("vozila")}/>
    </div>
    <div className="fi-layout">
      <Panel title={"Aktivnosti u "+year+". godini"} action={<Link to={statsLink("")}>Statistika →</Link>} subtitle="Mjesečni pregled evidentiranih događaja">{ready?<MonthChart rows={monthSeries(selected,period)}/>:<Empty>Podaci se učitavaju ili nisu dostupni.</Empty>}</Panel>
      <Panel title="Obavijesti i rokovi" subtitle="Liječnički, atesti, registracije i servisi · 30 dana">
        {ready?<><div className="fi-summary-line"><div><span>Isteklo</span><strong style={{color:"#b3261e"}}>{counts.expired}</strong></div><div><span>Uskoro istječe</span><strong style={{color:"#936000"}}>{counts.soon}</strong></div><div><span>Bez datuma</span><strong>{counts.missing}</strong></div></div>
        <div className="fi-alert-tabs">{[["","Sve"],...DEADLINE_GROUPS].map(([g,label])=><button type="button" className={group===g?"fi-selected":"fi-quiet"} key={g} onClick={()=>{setGroup(g);setShowAll(false);}}>{label}</button>)}</div>
        <div className="fi-alert-tabs">{[["attention","Isteklo i uskoro"],["missing","Bez datuma"]].map(([s,label])=><button key={s} className={status===s?"fi-selected":"fi-quiet"} onClick={()=>{setStatus(s);setShowAll(false);}}>{label}</button>)}</div>
        {alerts.length?<div className="fi-list">{(showAll?alerts:alerts.slice(0,5)).map(r=><Link key={r.group+":"+r.id} to={go(r.link.path,r.link.params)} className="fi-list-row"><div className="fi-row-main"><strong>{r.name}</strong><small>{r.detail} · {formatCalendarDate(r.date)}</small></div><DeadlineBadge row={r}/></Link>)}</div>:<Empty>{status==="missing"?"Nema nedostajućih rokova u ovom prikazu.":"Nema evidentiranih rokova koji istječu ili su istekli."}</Empty>}
        {alerts.length>5&&<div className="fi-list-footer"><button className="fi-quiet" onClick={()=>setShowAll(v=>!v)}>{showAll?"Prikaži manje":"Prikaži sve ("+alerts.length+")"}</button></div>}</>:<Empty>Rokovi još nisu dostupni.</Empty>}
      </Panel>
    </div>
    <div className="fi-metrics">
      <Metric label="Članovi u evidenciji" value={val(data.clanovi.length)} to={go("clanovi")}/>
      <Metric label="Stavke inventara" value={val(data.inventar.filter(a=>a.status!=="Rashodovano").length)} to={go("inventura")}/>
      <Metric label="Aktivna zaduženja" value={val(loans.length)} detail="Nepodmireni povrati opreme" tone="warning" to={go("knjiga-zaduzenja")}/>
      <Metric label="Planirane aktivnosti" value={val(future.length)} detail={year+". godina"} to={go("dogadaji")}/>
    </div>
    <div className="fi-layout">
      <Panel title="Trenutno zadužena oprema" subtitle={ready?loans.length+" aktivnih zaduženja":undefined} action={<Link to={go("knjiga-zaduzenja")}>Sva zaduženja →</Link>}>
        {!ready?<Empty>Učitavanje zaduženja…</Empty>:!loans.length?<Empty>Nema aktivnih zaduženja opreme.</Empty>:<div className="fi-list">{loans.slice(0,6).map(r=><Link key={r.id} className="fi-list-row" to={go("knjiga-zaduzenja",{oprema:r.linkId})}><div className="fi-row-main"><strong>{r.naziv}</strong><small>{r.inv||"Bez inv. broja"} · {r.target} · {formatCalendarDate(r.datumYMD)}</small></div><div className="fi-row-side"><Tone code="soon">{qtyLabel(r.kolicina)} {r.jedinica}</Tone></div></Link>)}</div>}
        {ready&&unlinkedAssignments.length>0&&<div className="fi-list-footer"><Link className="fi-link" to={go("inventura")}>{unlinkedAssignments.length} stavki u inventuri označeno kao zaduženo bez aktivnog zapisa zaduženja → Provjeri</Link></div>}
      </Panel>
      <Panel title="Posljednje aktivnosti" action={<Link to={go("dogadaji")}>Svi događaji →</Link>}>{!ready?<Empty>Učitavanje događaja…</Empty>:recent.length?<div className="fi-list">{recent.slice(0,5).map(listEvent)}</div>:<Empty>Još nema evidentiranih aktivnosti.</Empty>}</Panel>
    </div>
    {ready&&upcoming.length>0&&<Panel title="Nadolazeće aktivnosti" action={<Link to={go("dogadaji")}>Svi događaji →</Link>}><div className="fi-list">{upcoming.slice(0,5).map(listEvent)}</div></Panel>}
  </div>;
}
export default function Pocetna(){const {orgId,loading}=useActiveOrg();return orgId?<Dashboard key={orgId} orgId={orgId}/>:<div className="ft-insights"><Notice>{loading?"Učitavanje društva…":"Nije odabrano društvo."}</Notice></div>;}
