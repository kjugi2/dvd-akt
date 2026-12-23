import PushSettings from "../pwa/PushSettings";
import {normalizeCalendarDate} from "./calendarDates";
import {checkDue} from "./expansionUtils";
import {Link} from "react-router-dom";
import {useActiveOrg} from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import {ActionLink,Panel,Notice,Empty,Tone} from "../components/InsightUI";
import PlanningQuickAccess from "../components/PlanningQuickAccess";
import EquipmentQuickAccess from "../components/EquipmentQuickAccess";
import {PwaInstall} from "../pwa/PwaProvider";
import FireTrackIcon from "../components/FireTrackIcon";
import {orgRoute,yearRange,selectEvents,activityStats} from "./insightsUtils";
import {formatCalendarDate} from "./calendarDates";
import {attendanceProgress} from "./attendanceUtils";
import {HOME_COLLECTIONS,HOME_SHORTCUTS,homeNotices} from "./homeUtils";
import "./Pocetna.css";

const eventKinds={intervention:"Intervencija",training:"Vježba / obuka",youth:"Podmladak",other:"Aktivnost"};

function Stat({label,value,to,red}){
  return <Link className={"home-stat"+(red?" home-stat-red":"")} to={to}><span>{label}</span><strong>{value}</strong></Link>;
}

function NoticeGroup({group}){
  const hasRows=group.ready&&group.count>0;
  const content=<>
    <span className={"home-notice-icon home-notice-"+group.tone}><FireTrackIcon name={group.icon}/></span>
    <span className="home-notice-copy"><strong>{group.title}</strong><small>{group.summary}</small></span>
    <span className={"home-notice-count home-notice-"+group.tone}>{group.ready?group.count:"—"}</span>
    {(hasRows||group.link)&&<FireTrackIcon name="chevron" size={15} className="home-notice-chevron"/>}
  </>;
  if(!hasRows)return group.link?<Link className="home-notice-row" to={group.link}>{content}</Link>:<div className="home-notice-row">{content}</div>;
  return <details className="home-notice-group">
    <summary className="home-notice-row">{content}</summary>
    <div className="home-notice-details">
      {group.rows.map(r=><div key={r.id} className="home-notice-detail">
        <Link to={r.to} className="home-notice-copy"><strong>{r.name}</strong><small>{r.detail}</small></Link>
        <div className="home-detail-actions"><Tone code={r.code}>{r.status}</Tone>{r.action&&<Link className="fi-btn fi-quiet" to={r.action}>{r.actionLabel}</Link>}</div>
      </div>)}
      {group.link&&<div className="home-notice-footer"><Link to={group.link} className="fi-link">Otvori evidenciju →</Link></div>}
    </div>
  </details>;
}

function Dashboard({orgId}){
  const {data,readyBy,error}=useBookData(orgId,HOME_COLLECTIONS);
  const future=useBookData(orgId,["kalendar","preglediVozila","pregledPredlosci"]);
  const now=new Date(),year=now.getFullYear(),period=yearRange(year);
  const activityReady=["dogadaji","aktivnostiKategorije","aktivnosti"].every(key=>readyBy[key]);
  const {selected}=selectEvents(data.dogadaji,period,data.aktivnostiKategorije,data.aktivnosti,now);
  const stats=activityStats(selected).totals;
  const {selected:recent}=selectEvents(data.dogadaji,{},data.aktivnostiKategorije,data.aktivnosti,now);
  const incomplete=recent.filter(e=>attendanceProgress(e).missing>0);
  const notices=homeNotices(orgId,data,readyBy,now).filter(g=>g.id!=="vehicle"||!g.ready||g.count>0);
  const go=(path,params)=>orgRoute(orgId,path,params);
  const statsLink=vrsta=>go("statistika",{godina:year,vrsta});
  const val=v=>activityReady?v:"—";
  const upcoming=future.data.kalendar.filter(r=>["planned","confirmed"].includes(r.status)&&r.end.slice(0,10)>=normalizeCalendarDate(now)).sort((a,b)=>a.start.localeCompare(b.start)).slice(0,3);
  const due=future.readyBy.preglediVozila&&future.readyBy.pregledPredlosci&&readyBy.vozila?data.vozila.filter(v=>checkDue(v,future.data.preglediVozila,future.data.pregledPredlosci.find(p=>p.id===v.id)?.interval||7).due):[];

  return <div className="ft-insights ft-home">
    <header className="home-heading">
      <h2>Početna</h2>
      <div className="home-heading-actions"><PwaInstall/><ActionLink org={orgId} path="dogadaji" params={{novi:1}} primary><FireTrackIcon name="plus"/> Dodaj događaj/intervenciju</ActionLink></div>
    </header>
    {error&&<Notice error>{error}. Dio podataka trenutno nije dostupan.</Notice>}

    <Panel title="Događaji" action={<Link to={go("dogadaji")}>Svi događaji →</Link>} className="home-events">
      <div className="home-stat-strip" aria-label={"Održani događaji u "+year+". godini"}>
        <Stat label={"Događaji "+year+"."} value={val(stats.events)} to={statsLink("")}/>
        <Stat label="Intervencije" value={val(stats.intervention)} to={statsLink("intervention")} red/>
        <Stat label="Vježbe / obuke" value={val(stats.training)} to={statsLink("training")}/>
      </div>
      <h4 className="home-section-label">Zadnji događaji</h4>
      {!activityReady?<Empty>Događaji se učitavaju ili nisu dostupni.</Empty>:!recent.length?<Empty>Još nema evidentiranih događaja.</Empty>:<div className="home-event-list">
        {recent.slice(0,3).map(e=><Link className="home-event-row" key={e.id} to={go("dogadaji",{dogadaj:e.id})}>
          <span className={"home-event-dot home-event-"+e._kind}/>
          <div className="home-event-copy"><strong>{e.naziv||e.naslov||"Aktivnost"}</strong><small>{eventKinds[e._kind]||"Aktivnost"}{e.lokacija?" · "+e.lokacija:""}</small></div>
          <time dateTime={e._day}>{formatCalendarDate(e._day)}</time>
          <FireTrackIcon name="chevron" size={15}/>
        </Link>)}
      </div>}
      {activityReady&&incomplete.length>0&&<div className="home-time-reminder"><FireTrackIcon name="clock" size={15}/><Link to={go("dogadaji",{dogadaj:incomplete[0].id,vrijeme:1})}>Provjeri vrijeme sudionika ({incomplete.length})</Link></div>}
    </Panel>

    <EquipmentQuickAccess/>
    <PlanningQuickAccess/>
    <PushSettings/>
    <nav className="home-shortcuts" aria-label="Brze radnje">
      {HOME_SHORTCUTS.map(a=><Link key={a.label} to={go(a.path,a.params)}><FireTrackIcon name={a.icon}/><span>{a.label}</span></Link>)}
    </nav>

    {future.readyBy.kalendar&&<Panel title="Sljedeći termini" action={<Link to={go("kalendar")}>Kalendar →</Link>}>{upcoming.length?<div className="home-event-list">{upcoming.map(r=><Link className="home-event-row" key={r.id} to={go("kalendar",{termin:r.id,datum:r.start.slice(0,10)})}><div className="home-event-copy"><strong>{r.title}</strong><small>{r.location}</small></div><time>{formatCalendarDate(r.start.slice(0,10))} · {r.start.slice(11,16)}</time></Link>)}</div>:<Empty>Nema planiranih termina.</Empty>}</Panel>}
    <Panel title="Obavijesti" className="home-notices">{due.length>0&&<div className="home-time-reminder"><Link to={go("kontrolne-liste")}>Vozila za redovni kontrolni pregled: {due.length}</Link></div>}
      {notices.map(group=><NoticeGroup key={group.id} group={group}/>)}
    </Panel>
  </div>;
}
export default function Pocetna(){const {orgId,loading}=useActiveOrg();return orgId?<Dashboard key={orgId} orgId={orgId}/>:<div className="ft-insights"><Notice>{loading?"Učitavanje društva…":"Nije odabrano društvo."}</Notice></div>;}
