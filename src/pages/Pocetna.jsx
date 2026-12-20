import {useState} from "react";
import {Link} from "react-router-dom";
import {useActiveOrg} from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import {ActionLink,Panel,Notice,Empty,Metric,Tone,DeadlineBadge,MonthChart,useOrgName} from "../components/InsightUI";
import {orgRoute,yearRange,selectEvents,activityStats,monthSeries,deadlineRows,deadlineCounts,DEADLINE_GROUPS} from "./insightsUtils";
import {formatCalendarDate} from "./calendarDates";
import {durationLabel} from "./dogadajiUtils";
import {attendanceProgress} from "./attendanceUtils";
import {OperationalOverview} from "../components/OperationalUI";
import {vehicleAvailable} from "./operativaUtils";
import "./Pocetna.css";

const NAMES=["clanovi","vozila","dogadaji","aktivnostiKategorije","aktivnosti","atesti","inventar","skladiste","zaduzenja","posudbe","kontrolnaKnjiga"];

function Dashboard({orgId}){
  const {data,readyBy,error}=useBookData(orgId,NAMES);
  const name=useOrgName(orgId),now=new Date(),year=now.getFullYear(),period=yearRange(year);
  const [group,setGroup]=useState(""),[status,setStatus]=useState("attention"),[showAll,setShowAll]=useState(false);
  const [activityTab,setActivityTab]=useState("recent"),[showAllActivities,setShowAllActivities]=useState(false);
  const allReady=(...keys)=>keys.every(key=>readyBy[key]);
  const activityReady=allReady("dogadaji","aktivnostiKategorije","aktivnosti");
  const deadlineReady=allReady("clanovi","atesti","vozila");
  const operationsReady=allReady("vozila","inventar","skladiste","zaduzenja","posudbe","kontrolnaKnjiga","clanovi");
  const {selected,future}=selectEvents(data.dogadaji,period,data.aktivnostiKategorije,data.aktivnosti,now);
  const stats=activityStats(selected,data.clanovi,data.vozila).totals;
  const deadlines=deadlineRows(data.clanovi,data.atesti,data.vozila,now),counts=deadlineCounts(deadlines);
  const alerts=deadlines.filter(r=>(!group||r.group===group)&&(status==="attention"?["expired","soon"].includes(r.code):r.code===status));
  const {selected:recent,future:upcoming}=selectEvents(data.dogadaji,{},data.aktivnostiKategorije,data.aktivnosti,now);
  const incomplete=recent.filter(e=>attendanceProgress(e).missing>0);
  const eventList=activityTab==="recent"?recent:activityTab==="upcoming"?upcoming:incomplete;
  const go=(path,params)=>orgRoute(orgId,path,params);
  const statsLink=vrsta=>go("statistika",{godina:year,vrsta});
  const val=(isReady,v)=>isReady?v:"—";
  const setDeadlineStatus=value=>{setStatus(value);setShowAll(false);};
  const selectTab=value=>{setActivityTab(value);setShowAllActivities(false);};
  const listEvent=e=>{
    const progress=attendanceProgress(e);
    return <Link className="fi-list-row home-event-row" key={e.id} to={go("dogadaji",{dogadaj:e.id,...(activityTab==="incomplete"?{vrijeme:1}:{})})}>
      <div className="home-datebox"><strong>{String(e._start.getDate()).padStart(2,"0")}</strong><small>{e._start.toLocaleDateString("hr-HR",{month:"short"})}</small></div>
      <div className="fi-row-main"><strong>{e.naziv||e.naslov||"Aktivnost"}</strong>
        <small>{e._activity==="Bez vrste"?e._category:e._activity}{e.lokacija?" · "+e.lokacija:""}</small>
        <small>{progress.total} sudionika{progress.total?" · "+progress.recorded+"/"+progress.total+" s vremenom":""}</small>
      </div>
      <div className="fi-row-side">
        <Tone code={e._kind==="intervention"?"red":e._kind==="training"?"blue":e._kind==="youth"?"green":"neutral"}>{e._kind==="intervention"?"Intervencija":e._kind==="training"?"Vježba / obuka":e._kind==="youth"?"Podmladak":"Aktivnost"}</Tone>
        <small>{e._start.toLocaleTimeString("hr-HR",{hour:"2-digit",minute:"2-digit"})}</small>
        {activityTab!=="upcoming"&&progress.missing>0&&<Tone code="soon">{progress.missing} bez vremena</Tone>}
      </div>
    </Link>;
  };
  return <div className="ft-insights ft-home">
    <header className="home-heading">
      <div><p>{now.toLocaleDateString("hr-HR",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}</p><h2>{name}</h2><span>Operativni pregled društva</span></div>
      <div className="fi-actions"><ActionLink org={orgId} path="dogadaji" params={{novi:1,novaVrsta:"intervention"}}>+ Intervencija</ActionLink><ActionLink org={orgId} path="dogadaji" params={{novi:1}} primary>+ Dodaj aktivnost</ActionLink></div>
    </header>
    {error?<Notice error>{error}. Dio podataka trenutno nije dostupan.</Notice>:!NAMES.every(key=>readyBy[key])?<Notice>Učitavanje evidencija društva…</Notice>:null}
    <div className="home-metrics">
      <Metric label="Intervencije" value={val(activityReady,stats.intervention)} detail={year+". godina"} tone="red" to={statsLink("intervention")}/>
      <Metric label="Ostale aktivnosti" value={val(activityReady,stats.training+stats.other+stats.youth)} detail={activityReady?stats.training+" vježbi / obuka · "+stats.youth+" podmladak":"Ova godina"} tone="blue" to={statsLink("")}/>
      <Metric label="Sati članova" value={val(activityReady,durationLabel(stats.memberMinutes))} detail={activityReady?stats.participations+" sudjelovanja · "+stats.withoutTime+" bez vremena":"Ova godina"} to={statsLink("")}/>
      <Metric label="Raspoloživa vozila" value={val(readyBy.vozila,data.vozila.filter(vehicleAvailable).length+" / "+data.vozila.length)} detail="Operativna i nisu na terenu" tone="green" to={go("vozila")}/>
    </div>

    <nav className="home-shortcuts" aria-label="Brze radnje">
      <Link to={go("posudbe",{novi:1})}><span className="home-action-icon" aria-hidden="true">↗</span><span><strong>Posudi opremu</strong><small>Privremena posudba</small></span><i aria-hidden="true">›</i></Link>
      <Link to={go("vozila",{operativa:"tripStart"})}><span className="home-action-icon" aria-hidden="true">↗</span><span><strong>Izlazak vozila</strong><small>Evidentiraj odlazak</small></span><i aria-hidden="true">›</i></Link>
      <Link to={go("inventura",{operativa:"faultStart"})}><span className="home-action-icon home-action-red" aria-hidden="true">!</span><span><strong>Kvar opreme</strong><small>Prijavi neispravnost</small></span><i aria-hidden="true">›</i></Link>
      <Link to={go("vozila",{operativa:"faultStart"})}><span className="home-action-icon home-action-red" aria-hidden="true">!</span><span><strong>Kvar vozila</strong><small>Izvan službe / servis</small></span><i aria-hidden="true">›</i></Link>
    </nav>

    <div className="home-main-grid">
      <OperationalOverview orgId={orgId} data={data} ready={operationsReady}/>
      <Panel title="Obavijesti i rokovi" subtitle="Liječnički, atesti, registracije i servisi" className="home-deadlines">
        {deadlineReady?<><div className="home-alert-counts">
          {[["expired","Isteklo",counts.expired],["soon","U 30 dana",counts.soon],["missing","Bez datuma",counts.missing]].map(([key,label,count])=><button type="button" key={key} aria-pressed={status===key} className={"home-alert-button home-alert-"+key+(status===key?" home-alert-active":"")} onClick={()=>setDeadlineStatus(status===key?"attention":key)}><strong>{count}</strong><span>{label}</span></button>)}
        </div>
        <div className="home-alert-controls">
          <label><span>Vrsta roka</span><select value={group} onChange={e=>{setGroup(e.target.value);setShowAll(false);}}><option value="">Sve vrste</option>{DEADLINE_GROUPS.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
          <button type="button" className={status==="attention"?"fi-selected":"fi-quiet"} onClick={()=>setDeadlineStatus("attention")}>Isteklo i uskoro</button>
        </div>
        {alerts.length?<div className="fi-list">{(showAll?alerts:alerts.slice(0,5)).map(r=><Link key={r.group+":"+r.id} to={go(r.link.path,r.link.params)} className="fi-list-row"><div className="fi-row-main"><strong>{r.name}</strong><small>{r.detail} · {formatCalendarDate(r.date)}</small></div><DeadlineBadge row={r}/></Link>)}</div>:<Empty>{status==="missing"?"Nema nedostajućih rokova u ovom prikazu.":"Nema rokova za odabrani prikaz."}</Empty>}
        {alerts.length>5&&<div className="fi-list-footer"><button type="button" className="fi-quiet" onClick={()=>setShowAll(v=>!v)}>{showAll?"Prikaži manje":"Prikaži sve ("+alerts.length+")"}</button></div>}</>:<Empty>Rokovi još nisu dostupni.</Empty>}
      </Panel>
    </div>
    <div className="home-main-grid home-bottom-grid">
      <Panel title="Događaji" action={<Link to={go("dogadaji")}>Svi događaji →</Link>} className="home-events">
        <div className="home-event-tabs">{[["recent","Posljednji",recent.length],["upcoming","Planirani",upcoming.length],["incomplete","Bez vremena",incomplete.length]].map(([key,label,count])=><button type="button" key={key} className={activityTab===key?"fi-selected":"fi-quiet"} onClick={()=>selectTab(key)} aria-pressed={activityTab===key}>{label}{key!=="recent"&&activityReady&&<span>{count}</span>}</button>)}</div>
        {!activityReady?<Empty>Događaji se učitavaju ili nisu dostupni.</Empty>:eventList.length?<div className="fi-list">{(showAllActivities?eventList:eventList.slice(0,5)).map(listEvent)}</div>:<Empty>{activityTab==="incomplete"?"Nema prošlih događaja kojima nedostaju vremena sudionika.":activityTab==="upcoming"?"Nema planiranih aktivnosti.":"Još nema evidentiranih aktivnosti."}</Empty>}
        {activityReady&&eventList.length>5&&<div className="fi-list-footer"><button type="button" className="fi-quiet" onClick={()=>setShowAllActivities(v=>!v)}>{showAllActivities?"Prikaži manje":"Prikaži sve ("+eventList.length+")"}</button></div>}
      </Panel>
      <Panel title={"Aktivnosti u "+year+". godini"} action={<Link to={statsLink("")}>Statistika →</Link>} subtitle={activityReady?stats.events+" održanih · "+future.length+" planiranih":"Mjesečni pregled"} className="home-chart">
        {activityReady?<MonthChart rows={monthSeries(selected,period)}/>:<Empty>Podaci se učitavaju ili nisu dostupni.</Empty>}
      </Panel>
    </div>

    <div className="home-directory">
      <Link to={go("clanovi")}><span>Članovi u evidenciji</span><strong>{val(readyBy.clanovi,data.clanovi.length)}</strong><small>Otvori članove →</small></Link>
      <Link to={go("podmladak")}><span>Djeca / podmladak</span><strong>{val(activityReady,stats.youth)}</strong><small>Aktivnosti ove godine →</small></Link>
      <Link to={go("inventura")}><span>Stavke inventara</span><strong>{val(readyBy.inventar,data.inventar.filter(a=>a.status!=="Rashodovano").length)}</strong><small>Otvori inventuru →</small></Link>
      <Link to={go("posudbe")}><span>Posudbe opreme</span><strong>{val(readyBy.posudbe,data.posudbe.filter(r=>!r.razduzenoDatum).length)}</strong><small>Aktivne posudbe i povrati →</small></Link>
      <Link to={go("knjiga-zaduzenja")}><span>Knjiga zaduženja</span><strong>Oprema</strong><small>Pregled i razduženja →</small></Link>
      <Link to={go("kontrolna-knjiga")}><span>Kontrolna knjiga</span><strong>Zapisi rada</strong><small>Otvori evidenciju →</small></Link>
      <Link to={go("izvjestaji-sjednica")}><span>Izvještaji</span><strong>Izradi izvještaj</strong><small>Statistika i zapisnici →</small></Link>
    </div>
  </div>;
}
export default function Pocetna(){const {orgId,loading}=useActiveOrg();return orgId?<Dashboard key={orgId} orgId={orgId}/>:<div className="ft-insights"><Notice>{loading?"Učitavanje društva…":"Nije odabrano društvo."}</Notice></div>;}
