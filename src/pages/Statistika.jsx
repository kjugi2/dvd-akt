import {useState} from "react";
import {Link,useSearchParams} from "react-router-dom";
import {useActiveOrg} from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import {InsightHeader,ActionLink,Notice,Metric,Panel,MonthChart,CategoryBars,PeriodControls,Table,number} from "../components/InsightUI";
import {yearRange,rangeValid,selectEvents,activityStats,monthSeries,controlRows,controlSummary,orgRoute,KINDS} from "./insightsUtils";
import {durationLabel,interventionBreakdown} from "./dogadajiUtils";
import {csvDownload} from "./evidencijaUtils";
import {EXTINGUISHING_FIELDS} from "./interventionDetails";
import {operationalPeriodStats} from "./operativaUtils";
const NAMES=["dogadaji","clanovi","vozila","aktivnostiKategorije","aktivnosti","kontrolnaKnjiga","inventar","skladiste","zaduzenja","posudbe"];

function Workspace({orgId}){
  const [params]=useSearchParams(),now=new Date();
  const [period,setPeriod]=useState(()=>yearRange(/^\d{4}$/.test(params.get("godina")||"")?Number(params.get("godina")):now.getFullYear()));
  const [kind,setKind]=useState(()=>KINDS.some(([k])=>k===params.get("vrsta"))?params.get("vrsta"):"");
  const {data,ready,error}=useBookData(orgId,NAMES);
  const valid=rangeValid(period),available=ready&&valid;
  const {selected,future,undated}=selectEvents(data.dogadaji,period,data.aktivnostiKategorije,data.aktivnosti,now,kind);
  const {totals,people,vehicles,categories}=activityStats(selected,data.clanovi,data.vozila);
  const types=interventionBreakdown(selected,data.aktivnostiKategorije,data.aktivnosti);
  const controls=controlSummary(controlRows(data.kontrolnaKnjiga,data.inventar,data.clanovi,data.vozila,period));
  const operational=operationalPeriodStats(data,period);
  const val=v=>available?v:"—";
  const exportRows=(filename,rows,columns)=>csvDownload(filename,rows.map(r=>Object.fromEntries(columns.map(c=>[c.label,c.raw?c.raw(r):r[c.key]??""]))));
  const personColumns=[{key:"name",label:"Član",render:r=>data.clanovi.some(c=>c.id===r.id)?<Link className="fi-link" to={orgRoute(orgId,"clanovi",{clan:r.id})}>{r.name}</Link>:r.name},{key:"role",label:"Uloga"},{key:"events",label:"Sudjelovanja"},{key:"interventions",label:"Intervencije"},{key:"minutes",label:"Evidentirano vrijeme",render:r=>durationLabel(r.minutes),raw:r=>durationLabel(r.minutes)},{key:"withoutTime",label:"Bez upisanog vremena"}];
  const vehicleColumns=[{key:"name",label:"Vozilo",render:r=>data.vozila.some(v=>v.id===r.id)?<Link className="fi-link" to={orgRoute(orgId,"vozila",{vozilo:r.id})}>{r.name}</Link>:r.name},{key:"type",label:"Tip"},{key:"events",label:"Angažmani"},{key:"interventions",label:"Intervencije"},{key:"eventMinutes",label:"Trajanje povezanih događaja",render:r=>durationLabel(r.eventMinutes),raw:r=>durationLabel(r.eventMinutes)}];
  return <div className="ft-insights">
    <InsightHeader title="Statistika" subtitle="Pregled rada društva, članova, vozila i opreme"><ActionLink org={orgId} path="izvjestaji-sjednica">Izvještaji →</ActionLink></InsightHeader>
    <PeriodControls period={period} onChange={setPeriod} kind={kind} onKind={setKind} now={now}/>
    {error?<Notice error>{error}</Notice>:!ready?<Notice>Učitavanje evidencija…</Notice>:!valid?<Notice error>Ispravi odabrano razdoblje.</Notice>:null}
    <div className="fi-metrics">
      <Metric label="Ukupno aktivnosti" value={val(totals.events)} tone="blue"/>
      <Metric label="Intervencije" value={val(totals.intervention)} tone="red" detail={available?types.real+" pravih · "+types.internal+" internih · "+types.unmarked+" neoznačeno":undefined}/>
      <Metric label="Sati članova" value={val(durationLabel(totals.memberMinutes))} detail="Samo evidentirano vrijeme"/>
      <Metric label="Sudjelovanja članova" value={val(totals.participations)} detail={available?totals.withoutTime+" bez upisanog vremena":undefined}/>
    </div>
    {available&&<>
      <div className="fi-layout"><Panel title="Mjesečni pregled"><MonthChart rows={monthSeries(selected,period)}/></Panel><Panel title="Aktivnosti po kategorijama"><CategoryBars rows={categories}/></Panel></div>
      {(totals.withoutTime>0||totals.withoutDuration>0||future.length>0||undated>0)&&<Notice>{totals.withoutTime} sudjelovanja bez upisanih sati · {totals.withoutDuration} događaja bez valjanog trajanja · {future.length} budućih događaja izvan realiziranog rada · {undated} zapisa bez valjanog datuma u evidenciji.</Notice>}
      <Panel title="Sudjelovanje članova" subtitle="Broj aktivnosti i individualno evidentirano vrijeme" action={<button className="fi-quiet" disabled={!people.length} onClick={()=>exportRows("statistika-clanovi.csv",people,personColumns)}>Izvoz CSV</button>}><Table columns={personColumns} rows={people}/></Panel>
      <Panel title="Angažman vozila" subtitle="Trajanje povezanih događaja nije vrijeme vožnje ni rada motora." action={<button className="fi-quiet" disabled={!vehicles.length} onClick={()=>exportRows("statistika-vozila.csv",vehicles,vehicleColumns)}>Izvoz CSV</button>}><Table columns={vehicleColumns} rows={vehicles}/></Panel>
      <Panel title="Potrošnja sredstava za gašenje" subtitle="Samo evidentirane količine; nedostajući podaci ne računaju se kao potrošnja."><div className="fi-summary-line">{EXTINGUISHING_FIELDS.map(([key,label,unit])=>{const events=selected.filter(e=>e._kind==="intervention"),known=events.filter(e=>typeof e.intervencijaDetalji?.[key]==="number");return <div key={key}><span>{label}</span><strong>{known.length?number(known.reduce((sum,e)=>sum+e.intervencijaDetalji[key],0))+" "+unit:"—"}</strong><small>{known.length}/{events.length} intervencija s podatkom</small></div>})}</div></Panel>
      <Panel title="Operativna evidencija" subtitle="Za odabrano razdoblje, neovisno o vrsti aktivnosti. Ovi zapisi ne povećavaju broj događaja."><div className="fi-summary-line"><div><span>Nove posudbe</span><strong>{operational.temporaryLoans}</strong></div><div><span>Nova zaduženja</span><strong>{operational.loans}</strong></div><div><span>Izlasci vozila</span><strong>{operational.trips}</strong></div><div><span>Povratci vozila</span><strong>{operational.returned}</strong></div><div><span>Prijavljeni kvarovi</span><strong>{operational.faults}</strong></div><div><span>Popravci</span><strong>{operational.repairs}</strong></div><div><span>Evidentirani kilometri</span><strong>{number(operational.kilometers)} km</strong><small>{operational.withoutKm} povrataka bez potpune kilometraže</small></div></div><div className="fi-list-footer"><ActionLink org={orgId} path="vozila" params={{operativa:"history"}}>Povijest vozila</ActionLink><ActionLink org={orgId} path="inventura" params={{operativa:"history"}}>Povijest kvarova</ActionLink></div></Panel>
      <Panel title="Rad opreme iz kontrolne knjige" subtitle="Za odabrano razdoblje, neovisno o filtru vrste aktivnosti." action={<Link to={orgRoute(orgId,"kontrolna-knjiga")}>Kontrolna knjiga →</Link>}><div className="fi-summary-line"><div><span>Zapisi rada</span><strong>{controls.entries}</strong></div><div><span>Evidentirano trajanje</span><strong>{durationLabel(controls.minutes)}</strong></div><div><span>Dodano gorivo</span><strong>{number(controls.fuel)} l</strong></div></div></Panel>
    </>}
  </div>;
}
export default function Statistika(){const {orgId}=useActiveOrg();return orgId?<Workspace key={orgId} orgId={orgId}/>:<div className="ft-insights"><Notice>Učitavanje društva…</Notice></div>;}
