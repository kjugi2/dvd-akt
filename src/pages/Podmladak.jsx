import {useState} from "react";
import {Link} from "react-router-dom";
import useActiveOrg from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import {mayView,mayEdit,fullPage,mayViewYouth} from "./permissionsUtils";
import {InsightHeader,Metric,Panel,Notice,PeriodControls,Table,Empty} from "../components/InsightUI";
import {yearRange,rangeValid,selectEvents,orgRoute} from "./insightsUtils";
import {formatCalendarDate} from "./calendarDates";
import {durationLabel,eventDuration} from "./dogadajiUtils";
import {eventYouthIds,youthSummary} from "./youthUtils";
import {csvDownload} from "./evidencijaUtils";

export default function Podmladak(){
  const session=useActiveOrg(),{orgId}=session,now=new Date();
  const [period,setPeriod]=useState(()=>yearRange(now.getFullYear()));
  const names=["clanovi","dogadaji",...(mayView(session,"aktivnosti")?["aktivnostiKategorije","aktivnosti"]:[])];
  const {data,ready,error}=useBookData(orgId,names);
  if(!mayViewYouth(session))return <div className="ft-insights"><Notice error>Za podmladak je potreban pristup Članovima i Događajima.</Notice></div>;
  const valid=rangeValid(period),available=ready&&valid;
  const {selected,future}=selectEvents(data.dogadaji,period,data.aktivnostiKategorije||[],data.aktivnosti||[],now,"youth");
  const {totals,people}=youthSummary(selected,data.clanovi);
  const eventRows=[...future.map(e=>({...e,planned:true})),...selected].map(e=>({...e,youth:eventYouthIds(e,data.clanovi).length}));
  const route=(path,params)=>orgRoute(orgId,path,params);
  const canEvent=mayEdit(session,"podmladak")&&mayEdit(session,"dogadaji")&&fullPage(session,"dogadaji");
  const val=v=>available?v:"—";
  const memberColumns=[{key:"name",label:"Član",render:r=>data.clanovi.some(c=>c.id===r.id)?<Link className="fi-link" to={route("clanovi",{clan:r.id})}>{r.name}</Link>:r.name},{key:"role",label:"Članstvo",render:r=>r.current?r.role:"Raniji podmladak"},{key:"events",label:"Sudjelovanja"},{key:"minutes",label:"Vrijeme",render:r=>durationLabel(r.minutes)},{key:"withoutTime",label:"Bez upisanog vremena"}];
  const eventColumns=[{key:"naziv",label:"Aktivnost",render:r=><Link className="fi-link" to={route("dogadaji",{dogadaj:r.id})}>{r.naziv||"Aktivnost"}</Link>},{key:"_day",label:"Datum",render:r=>formatCalendarDate(r._day)},{key:"_activity",label:"Vrsta"},{key:"youth",label:"Podmladak"},{key:"duration",label:"Trajanje",render:r=>r.planned?"Planirano":durationLabel(eventDuration(r))},{key:"action",label:"Akcije",render:r=><Link className="fi-link" to={route("dogadaji",{dogadaj:r.id,...(canEvent&&!r.planned?{vrijeme:1}:{})})}>{canEvent&&!r.planned?"Vrijeme članova":"Pregled"}</Link>}];
  return <div className="ft-insights">
    <InsightHeader title="Djeca / podmladak" subtitle="Članovi podmlatka i mladeži, njihove vježbe, natjecanja i sudjelovanja.">
      {mayEdit(session,"podmladak")&&mayEdit(session,"clanovi")&&<Link className="fi-btn fi-quiet" to={route("clanovi",{novi:"podmladak"})}>+ Dodaj člana</Link>}
      {canEvent&&<Link className="fi-btn fi-primary" to={route("dogadaji",{novi:1,novaVrsta:"youth",skupina:"youth"})}>+ Dodaj aktivnost</Link>}
    </InsightHeader>
    <PeriodControls period={period} onChange={setPeriod} now={now}/>
    {error?<Notice error>{error}</Notice>:!ready?<Notice>Učitavanje evidencije…</Notice>:!valid?<Notice error>Provjeri razdoblje.</Notice>:null}
    <div className="fi-metrics">
      <Metric label="Članovi podmlatka / mladeži" value={ready?totals.currentMembers:"—"} tone="green" detail="Trenutačno članstvo"/>
      <Metric label="Aktivnosti" value={val(totals.activities)} tone="blue" detail={available?future.length+" planiranih":undefined}/>
      <Metric label="Sudjelovanja" value={val(totals.participations)}/>
      <Metric label="Sati podmlatka" value={val(durationLabel(totals.minutes))} detail={available?totals.withoutTime+" bez vremena":undefined}/>
    </div>
    {available&&<>
      <Panel title="Članovi i sudjelovanja" subtitle="Članovi s ulogom Podmladak ili Mladež; sati odraslih voditelja nisu u zbroju." action={<button type="button" className="fi-quiet" disabled={!people.length} onClick={()=>csvDownload("podmladak-statistika.csv",people.map(r=>({Član:r.name,Članstvo:r.current?r.role:"Raniji podmladak",Sudjelovanja:r.events,Trajanje:durationLabel(r.minutes),"Bez vremena":r.withoutTime})))}>Izvoz CSV</button>}>
        {!people.length?<Empty>Nema evidentiranih članova podmlatka. U kartici Članovi odaberi ulogu Podmladak ili Mladež.</Empty>:<Table rows={people} columns={memberColumns}/>}
      </Panel>
      <Panel title="Aktivnosti podmlatka" subtitle="Vježbe, natjecanja, izleti i druge aktivnosti za odabrano razdoblje." action={<Link className="fi-link" to={route("dogadaji",{skupina:"youth"})}>Svi događaji podmlatka ›</Link>}>
        <Table rows={eventRows} columns={eventColumns} empty="Nema aktivnosti u odabranom razdoblju."/>
      </Panel>
    </>}
  </div>;
}
