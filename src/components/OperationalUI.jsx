import {useEffect,useMemo,useRef,useState} from "react";
import {Link,useSearchParams} from "react-router-dom";
import useBookData from "../hooks/useBookData";
import {useActiveOrg} from "../hooks/useActiveOrg";
import {mayEdit,mayView} from "../pages/permissionsUtils";
import {saveOperationalFault,saveVehicleTrip} from "../services/evidencije";
import {ActionLink,Panel,Metric,Tone,Empty,Notice,Table} from "./InsightUI";
import EventDateTimePicker from "./EventDateTimePicker";
import {parseLocalDateTime} from "../pages/eventTimeUtils";
import {BookModal,Field,Section,MemberSelect} from "./BookUI";
import {normalizeCalendarDate,formatCalendarDate} from "../pages/calendarDates";
import {currentFault,currentTrip,equipmentGroups,equipmentBySource,vehicleFaultStatus,vehicleAvailable,localDateTime,formatLocalDateTime,defaultRepairStatus,operationNumber,operationFaultLabel} from "../pages/operativaUtils";
import {orgRoute,currentLoans} from "../pages/insightsUtils";
import {vehicleName,qtyLabel,rowSearch,inventoryNumber,normalizeInv,temporaryLoanStatus} from "../pages/evidencijaUtils";
import {STATE_COLLECTIONS,currentOdometer} from "../pages/vehicleLedgerUtils";
import "../pages/Evidencije.css";
import "../pages/OperationalUI.css";

const EQUIPMENT=["inventar","skladiste","kontrolnaKnjiga","clanovi"];
const VEHICLES=["vozila","clanovi","dogadaji",...STATE_COLLECTIONS];
const labelSource={inventar:"Inventura",skladiste:"Ručna zaliha",kontrolnaKnjiga:"Kontrolna knjiga",vozila:"Vozila"};
const routeFor={inventar:"inventura",skladiste:"knjiga-zaduzenja",kontrolnaKnjiga:"kontrolna-knjiga",vozila:"vozila"};
const targetKey=t=>t.module+":"+t.row.id;
const sourceLabel=t=>t.module==="vozila"?vehicleName(t.row):[operationNumber(t.row),t.row.naziv].filter(Boolean).join(" · ")||"Oprema";
const groupLabel=g=>[g.number,g.name].filter(Boolean).join(" · ");
const routeTarget=(org,t,kind)=>orgRoute(org,routeFor[t.module],{[t.module==="vozila"?"vozilo":"oprema"]:t.module==="kontrolnaKnjiga"?operationNumber(t.row)||t.row.id:t.row.id,operativa:kind,izvor:t.module,stavka:t.row.id});
const faultRows=(groups,vehicles)=>{
  const rows=[];
  for(const g of groups){
    if(g.open.length)for(const t of g.open)rows.push({...t,key:targetKey(t)+":"+t.fault.id,label:groupLabel(g)});
    else if(g.legacy)rows.push({...g.legacy,key:targetKey(g.legacy)+":legacy",label:groupLabel(g),fault:null});
  }
  for(const v of vehicles)if(currentFault(v)||vehicleFaultStatus(v))rows.push({module:"vozila",row:v,fault:currentFault(v),key:"vozila:"+v.id,label:vehicleName(v)});
  return rows.sort((a,b)=>(b.fault?.datum||"").localeCompare(a.fault?.datum||"")||a.label.localeCompare(b.label,"hr"));
};
export function OperationalOverview({orgId,data,ready}){
  const [filter,setFilter]=useState(""),[all,setAll]=useState(false);
  const loans=currentLoans(data.zaduzenja,data.skladiste,data.inventar,data.clanovi,data.vozila);
  const temporary=currentLoans(data.posudbe,data.skladiste,data.inventar,data.clanovi,data.vozila);
  const groups=equipmentGroups(data.inventar,data.skladiste,data.kontrolnaKnjiga);
  const equipmentFaults=groups.filter(g=>g.open.length||g.legacy).length;
  const trips=data.vozila.filter(currentTrip),badVehicles=data.vozila.filter(v=>currentFault(v)||vehicleFaultStatus(v));
  const unlinked=data.inventar.filter(a=>a.status==="Zaduženo"&&!loans.some(l=>l.inventarId===a.id||(normalizeInv(inventoryNumber(a))&&normalizeInv(l.inv)===normalizeInv(inventoryNumber(a)))));
  const go=(path,params)=>orgRoute(orgId,path,params);
  const rows=[
    ...loans.map(z=>({id:"loan:"+z.id,kind:"loan",name:[z.inv,z.naziv].filter(Boolean).join(" · "),detail:z.target+" · "+qtyLabel(z.kolicina)+" "+z.jedinica+" · "+formatCalendarDate(z.datumYMD),code:"soon",status:z.targetType==="Vozilo"?"Zaduženo vozilu":"Zaduženo članu",to:go("knjiga-zaduzenja",{oprema:z.linkId}),action:go("knjiga-zaduzenja",{povrat:z.id}),actionLabel:"Razduži"})),
    ...temporary.map(z=>({id:"temporary:"+z.id,kind:"temporary",name:[z.inv,z.naziv].filter(Boolean).join(" · "),detail:z.target+" · "+qtyLabel(z.kolicina)+" "+z.jedinica+" · povrat "+formatCalendarDate(z.planiraniPovrat),code:temporaryLoanStatus(z)==="overdue"?"expired":"blue",status:temporaryLoanStatus(z)==="overdue"?"Rok povrata prošao":"Posuđeno",to:go("posudbe",{oprema:z.linkId}),action:go("posudbe",{povrat:z.id}),actionLabel:"Vrati"})),
    ...unlinked.map(a=>({id:"unlinked:"+a.id,kind:"loan",name:[a.inv,a.naziv].filter(Boolean).join(" · "),detail:"Označeno zaduženo u inventuri; nema aktivnog zapisa u knjizi.",status:"Provjeri zaduženje",code:"soon",to:go("inventura",{oprema:a.id})})),
    ...trips.map(v=>{const t=currentTrip(v);return {id:"trip:"+v.id,kind:"trip",name:vehicleName(v),detail:t.clanNaziv+" · "+t.svrha+" · "+formatLocalDateTime(t.izlazak),code:"blue",status:"Na terenu",to:routeTarget(orgId,{module:"vozila",row:v},"history"),action:routeTarget(orgId,{module:"vozila",row:v},"tripEnd"),actionLabel:"Povratak"};}),
    ...faultRows(groups,data.vozila).map(t=>({id:"fault:"+t.key,kind:t.module==="vozila"?"vehicle":"equipment",name:t.label,detail:t.fault?.opis||"Zatečeno stanje: "+(operationFaultLabel(t.row,t.module)),code:"expired",status:t.fault?.stanje||operationFaultLabel(t.row,t.module),to:routeTarget(orgId,t,"history"),action:routeTarget(orgId,t,"faultEnd"),actionLabel:"Popravak"}))
  ];
  const metrics=[["temporary","Aktivne posudbe",temporary.length,"blue"],["loan","Aktivna zaduženja",loans.length+unlinked.length,"warning"],["trip","Vozila na terenu",trips.length,"blue"],["equipment","Neispravna oprema",equipmentFaults,"red"],["vehicle","Vozila izvan službe",badVehicles.length,"red"]];
  const priority={vehicle:0,equipment:1,temporary:2,trip:3,loan:4};
  const visible=rows.filter(r=>!filter||r.kind===filter).sort((a,b)=>priority[a.kind]-priority[b.kind]);
  return <section className="op-overview">
    <Panel title="Operativno stanje društva" subtitle="Posudbe, zaduženja, izlasci i kvarovi">
      <div className="op-metrics">{metrics.map(([key,title,value,tone])=><button type="button" aria-pressed={filter===key} className={"op-metric-button"+(filter===key?" op-metric-selected":"")} key={key} onClick={()=>{setFilter(v=>v===key?"":key);setAll(false);}}><Metric label={title} value={ready?value:"—"} tone={tone}/></button>)}</div>
      <div className="op-filter-heading"><strong>{filter?metrics.find(m=>m[0]===filter)?.[1]:"Svi aktivni zapisi"}{ready?" ("+visible.length+")":""}</strong>{filter&&<button type="button" className="fi-quiet" onClick={()=>{setFilter("");setAll(false);}}>Prikaži sve</button>}</div>
      {!ready?<Empty>Operativni podaci još nisu dostupni.</Empty>:!visible.length?<Empty>{filter?"Nema aktivnih zapisa u odabranoj kategoriji.":"Nema aktivnih posudbi, zaduženja, izlazaka ni evidentiranih kvarova."}</Empty>:<div className="fi-list">{(all?visible:visible.slice(0,5)).map(r=><div className="fi-list-row op-row" key={r.id}><Link to={r.to} className="fi-row-main op-row-link"><strong>{r.name}</strong><small>{r.detail}</small></Link><Tone code={r.code}>{r.status}</Tone>{r.action&&<Link className="fi-btn fi-quiet" to={r.action}>{r.actionLabel}</Link>}</div>)}</div>}
      {ready&&visible.length>5&&<div className="fi-list-footer"><button className="fi-quiet" onClick={()=>setAll(x=>!x)}>{all?"Prikaži manje":"Prikaži sve ("+visible.length+")"}</button></div>}
    </Panel>
  </section>;
}
export function OperationalSection({orgId,scope,linkedId=""}){
  const session=useActiveOrg(),{user}=session;
  const names=scope==="vehicles"?VEHICLES:EQUIPMENT;
  const {data,ready,error}=useBookData(orgId,names);
  return <OperationsPanel key={orgId+scope} orgId={orgId} uid={user?.uid} scope={scope} linkedId={linkedId} data={data} ready={ready} loadError={error}/>;
}
function OperationsPanel({orgId,uid,scope,linkedId,data,ready,loadError}){
  const [params,setParams]=useSearchParams();
  const [modal,setModal]=useState(null),[showHistory,setShowHistory]=useState(false),[search,setSearch]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[formError,setFormError]=useState("");
  const session=useActiveOrg();
  const canTarget=t=>t&&(mayEdit(session,t.module)||(t.module!=="vozila"&&mayView(session,t.module)&&mayEdit(session,"kontrolnaKnjiga")));
  const busyRef=useRef(false);
  const vehicles=(data.vozila||[]).map(row=>scope==="vehicles"?{...row,kilometraza:currentOdometer(row,data.kilometrazaStanje?.find(s=>s.id===row.id),data.odrzavanjeStanje?.find(s=>s.id===row.id))??row.kilometraza}:row),members=data.clanovi||[];
  const groups=useMemo(()=>equipmentGroups(data.inventar,data.skladiste,data.kontrolnaKnjiga),[data.inventar,data.skladiste,data.kontrolnaKnjiga]);
  const allTargets=scope==="vehicles"?vehicles.map(row=>({module:"vozila",row})):groups.map(g=>g.primary);
  const linkedVehicle=params.get("vozilo")||"";
  const selectedGroups=groups.filter(g=>(!linkedId||g.number===String(linkedId).toUpperCase().replace(/\s+/g,"")||g.sources.some(s=>s.row.id===linkedId))&&(!linkedVehicle||g.sources.some(s=>s.row.voziloId===linkedVehicle)));
  const selectedVehicles=vehicles.filter(v=>!linkedId||v.id===linkedId);
  const faults=faultRows(selectedGroups,selectedVehicles);
  const trips=selectedVehicles.filter(currentTrip).map(row=>({module:"vozila",row,trip:currentTrip(row)}));
  const availableFault=scope==="vehicles"?selectedVehicles.filter(v=>!currentFault(v)).map(row=>({module:"vozila",row})):selectedGroups.filter(g=>g.number&&!g.open.length&&g.primary.row.status!=="Rashodovano").map(g=>g.primary);
  const availableTrips=selectedVehicles.filter(vehicleAvailable).map(row=>({module:"vozila",row}));
  const faultsFor=row=>Array.isArray(row.operativniKvarovi)?row.operativniKvarovi:[];
  const tripsFor=row=>Array.isArray(row.operativniIzlasci)?row.operativniIzlasci:[];
  const linkedEvent=params.get("dogadaj")||"",linkedMember=params.get("clan")||"";
  const faultHistory=scope==="vehicles"?selectedVehicles.flatMap(row=>faultsFor(row).map(fault=>({module:"vozila",row,fault,label:vehicleName(row)}))):selectedGroups.flatMap(g=>g.faults.map(t=>({...t,label:groupLabel(g)})));
  const tripHistory=selectedVehicles.flatMap(row=>tripsFor(row).map(trip=>({module:"vozila",row,trip,label:vehicleName(row)})));
  const canWrite=ready&&!!uid&&!busy&&(scope==="vehicles"?mayEdit(session,"vozila"):["inventar","skladiste","kontrolnaKnjiga"].some(module=>canTarget({module})));
  function open(kind,target=null,choiceList=null){if(!canWrite||target&&!canTarget(target))return;const allowed=choiceList?.filter(canTarget);if(allowed&&!allowed.length)return;setMessage("");setFormError("");setModal({kind,target,choiceList:allowed});}
  useEffect(()=>{
    const kind=params.get("operativa");
    if(!ready||!uid||!kind||busyRef.current)return;
    const source=params.get("izvor"),id=params.get("stavka")||linkedId;
    if(kind==="history")setShowHistory(true);
    else if(["tripStart","tripEnd","faultStart","faultEnd"].includes(kind)){
      const choices=kind==="tripStart"?availableTrips:kind==="tripEnd"?trips:kind==="faultStart"?availableFault:faults;
      let target=choices.find(t=>t.row.id===id&&(!source||t.module===source));
      if(!target&&id&&scope==="equipment"){const group=equipmentBySource(groups,source||"inventar",id)||selectedGroups.find(g=>g.sources.some(s=>s.row.id===id)||g.number===id);if(group)target=choices.find(t=>group.sources.some(s=>targetKey(s)===targetKey(t)));}
      if(id&&!target){setMessage("Odabrana stavka trenutačno nije dostupna za ovu radnju. Provjeri operativno stanje.");}
      else open(kind,target||null,choices);
    }
    const next=new URLSearchParams(params);next.delete("operativa");next.delete("izvor");next.delete("stavka");setParams(next,{replace:true});
  },[ready,uid,params,scope,linkedId]); // once per explicit navigation
  async function save(form,target){
    if(busyRef.current||!uid||!ready||!canTarget(target))return;
    busyRef.current=true;setBusy(true);setFormError("");
    try{
      if(modal.kind.startsWith("trip"))await saveVehicleTrip(orgId,uid,target.row.id,form,modal.kind==="tripEnd");
      else await saveOperationalFault(orgId,uid,{module:target.module,id:target.row.id},form,modal.kind==="faultEnd");
      setModal(null);
    }catch(e){setFormError(e?.message||"Spremanje nije uspjelo.");}
    finally{busyRef.current=false;setBusy(false);}
  }
  const tripColumns=[{key:"label",label:"Vozilo"},{key:"driver",label:"Vozač",render:t=>t.trip.clanNaziv||"—"},{key:"reason",label:"Svrha / događaj",render:t=><div className="fi-row-main"><strong>{t.trip.svrha}</strong>{t.trip.eventId&&<Link className="fi-link" to={orgRoute(orgId,"dogadaji",{dogadaj:t.trip.eventId})}>{t.trip.eventNaziv||"Povezani događaj"}</Link>}</div>},{key:"out",label:"Izlazak",render:t=>formatLocalDateTime(t.trip.izlazak)},{key:"in",label:"Povratak",render:t=>t.trip.povratak?formatLocalDateTime(t.trip.povratak):<Tone code="blue">Na terenu</Tone>},{key:"km",label:"Kilometraža",render:t=>[t.trip.kmOd===""?"—":t.trip.kmOd,t.trip.kmDo==null||t.trip.kmDo===""?"—":t.trip.kmDo].join(" – ")},{key:"note",label:"Napomena",render:t=>[t.trip.napomena,t.trip.napomenaPovratka].filter(Boolean).join(" · ")||"—"}];
  const faultColumns=[{key:"label",label:"Oprema / vozilo"},{key:"state",label:"Stanje",render:r=>r.fault.zatvorenDatum?<Tone code="valid">Popravljeno</Tone>:<Tone code="expired">{r.fault.stanje}</Tone>},{key:"date",label:"Prijava",render:r=><div className="fi-row-main"><strong>{formatCalendarDate(r.fault.datum)}</strong><small>{r.fault.clanNaziv||"—"}</small></div>},{key:"desc",label:"Opis kvara",render:r=><div className="fi-row-main"><span>{r.fault.opis}</span>{r.fault.controlBookId&&<Link className="fi-link" to={orgRoute(orgId,"kontrolna-knjiga",{oprema:operationNumber(r.row)||r.row.id})}>Povezani zapis rada</Link>}</div>},{key:"fix",label:"Popravak",render:r=><div className="fi-row-main"><strong>{formatCalendarDate(r.fault.zatvorenDatum)}</strong><small>{[r.fault.popravak,r.fault.popravioClanNaziv].filter(Boolean).join(" · ")||"—"}</small></div>},{key:"cost",label:"Trošak",render:r=>r.fault.trosak===""||r.fault.trosak==null?"—":Number(r.fault.trosak).toLocaleString("hr-HR",{style:"currency",currency:"EUR"})}];
  const listMatches=(r)=> (!linkedEvent||r.trip?.eventId===linkedEvent)&&(!linkedMember||r.trip?.clanId===linkedMember||r.fault?.clanId===linkedMember||r.fault?.popravioClanId===linkedMember)&&rowSearch(search,[r.label,r.fault?.opis,r.fault?.popravak,r.fault?.clanNaziv,r.trip?.clanNaziv,r.trip?.svrha,r.trip?.eventNaziv]);
  return <div className="ft-insights ft-books op-section">
    <Panel title={scope==="vehicles"?"Izlasci vozila i kvarovi":"Kvarovi i održavanje opreme"} subtitle={scope==="vehicles"?"Trenutno operativno stanje i povijest vozila":"Prijava neispravnosti i vraćanje opreme u uporabu"} action={<div className="fi-actions">{scope==="vehicles"&&<button type="button" className="fi-primary" disabled={!canWrite||!availableTrips.length} onClick={()=>open("tripStart",null,availableTrips)}>+ Izlazak vozila</button>}<button type="button" className={scope==="vehicles"?"fi-quiet":"fi-primary"} disabled={!canWrite||!availableFault.length} onClick={()=>open("faultStart",null,availableFault)}>+ Prijavi kvar</button><button type="button" className="fi-quiet" onClick={()=>setShowHistory(x=>!x)} aria-expanded={showHistory}>{showHistory?"Sakrij povijest":"Povijest"}</button></div>}>
      {loadError?<Notice error>{loadError}</Notice>:!ready?<Empty>Učitavanje operativnog stanja…</Empty>:!faults.length&&!trips.length?<Empty>Nema aktivnih izlazaka ili kvarova u ovom prikazu.</Empty>:<div className="fi-list">
        {trips.map(t=><div className="fi-list-row op-row" key={targetKey(t)}><div className="fi-row-main"><strong>{sourceLabel(t)}</strong><small>{t.trip.clanNaziv} · {t.trip.svrha} · {formatLocalDateTime(t.trip.izlazak)}</small></div><Tone code="blue">Na terenu</Tone><button type="button" className="fi-quiet" disabled={!canWrite} onClick={()=>open("tripEnd",t,[t])}>Evidentiraj povratak</button></div>)}
        {faults.map(t=><div className="fi-list-row op-row" key={t.key}><div className="fi-row-main"><strong>{t.label}</strong><small>{t.fault?.opis||"Zatečeno stanje: "+operationFaultLabel(t.row,t.module)}{t.fault?.datum?" · "+formatCalendarDate(t.fault.datum):""}</small></div><Tone code="expired">{t.fault?.stanje||operationFaultLabel(t.row,t.module)}</Tone><button type="button" className="fi-quiet" disabled={!canWrite||!canTarget(t)} onClick={()=>open("faultEnd",t,[t])}>Evidentiraj popravak</button></div>)}
      </div>}
      {message&&<Notice error>{message}</Notice>}
      {showHistory&&ready&&<div className="op-history">{(linkedMember||linkedEvent)&&<div className="bk-link-filter">Povijest filtrirana prema {linkedMember?"članu":"događaju"}. <button type="button" className="fi-quiet" onClick={()=>{const next=new URLSearchParams(params);next.delete("clan");next.delete("dogadaj");setParams(next,{replace:true});}}>Prikaži sve</button></div>}<div className="bk-filters"><Field label="Pretraži povijest"><input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Naziv, član, opis…"/></Field></div>{scope==="vehicles"&&<><h4>Povijest izlazaka</h4><Table columns={tripColumns} rows={tripHistory.filter(listMatches).sort((a,b)=>b.trip.izlazak.localeCompare(a.trip.izlazak)).map(t=>({...t,id:targetKey(t)+":"+t.trip.id}))} empty="Nema evidentiranih izlazaka."/></>}<h4>Povijest kvarova i popravaka</h4><Table columns={faultColumns} rows={faultHistory.filter(listMatches).sort((a,b)=>(b.fault.datum||"").localeCompare(a.fault.datum||"")).map(t=>({...t,id:targetKey(t)+":"+t.fault.id}))} empty="Nema evidentiranih kvarova."/></div>}
    </Panel>
    {modal&&<OperationEditor key={modal.kind+":"+(modal.target?targetKey(modal.target):"new")} modal={modal} scope={scope} options={modal.choiceList||allTargets} members={members} events={data.dogadaji||[]} busy={busy} error={formError} close={()=>{if(!busyRef.current)setModal(null);}} save={save}/>}
  </div>;
}
function OperationEditor({modal,scope,options,members,events,busy,error,close,save}){
  const isVehicle=scope==="vehicles",isTrip=modal.kind.startsWith("trip"),closing=modal.kind.endsWith("End");
  const [choice,setChoice]=useState(()=>modal.target?targetKey(modal.target):options.length===1?targetKey(options[0]):"");
  const target=options.find(t=>targetKey(t)===choice);
  const init=t=>({datum:normalizeCalendarDate(new Date()),opis:"",stanje:isVehicle?"Neispravno":"Neispravno",status:t?defaultRepairStatus(t.row):"Na skladištu",clanId:"",trosak:"",faultId:t?.fault?.id||"",tripId:t?.trip?.id||"",izlazak:localDateTime(),povratak:localDateTime(),kmOd:t?.row?.kilometraza??"",kmDo:"",svrha:"",eventId:"",napomena:""});
  const [form,setForm]=useState(()=>init(target));
  const [clockOpen,setClockOpen]=useState(false);
  const change=(key,value)=>setForm(f=>({...f,[key]:value}));
  const choose=key=>{setClockOpen(false);setChoice(key);setForm(init(options.find(t=>targetKey(t)===key)));};
  const field=(key,props={})=><input {...props} value={form[key]} onChange={e=>change(key,e.target.value)} disabled={busy}/>;
  const title={tripStart:"Evidentiraj izlazak vozila",tripEnd:"Evidentiraj povratak vozila",faultStart:isVehicle?"Prijavi kvar vozila":"Prijavi kvar opreme",faultEnd:"Evidentiraj popravak"}[modal.kind];
  const eventOptions=events.filter(e=>Array.isArray(e.vozila)&&e.vozila.includes(target?.row.id));
  return <BookModal title={title} description="Zapis se povezuje s odabranom stavkom. Povijest ostaje sačuvana." busy={busy} error={error} close={close} submit={e=>{e.preventDefault();if(target&&!clockOpen)save(form,target);}} disableSave={!target||clockOpen} saveLabel={closing?"Potvrdi završetak":"Spremi zapis"}>
    <Section title={isVehicle?"Vozilo":"Oprema"}><Field label={isVehicle?"Odaberi vozilo":"Odaberi inventarsku stavku"} required><select required value={choice} disabled={busy||!!modal.target} onChange={e=>choose(e.target.value)}><option value="">Odaberi…</option>{options.map(t=><option key={targetKey(t)} value={targetKey(t)}>{sourceLabel(t)}{!isVehicle?" · "+labelSource[t.module]:""}</option>)}</select></Field>
      {!options.length&&<p className="bk-help">Nema dostupnih stavki za ovu radnju.</p>}
      {target&&closing&&<div className="bk-picker-preview"><strong>{target.trip?.svrha||target.fault?.opis||"Zatečeno neispravno stanje"}</strong><span>{target.trip?formatLocalDateTime(target.trip.izlazak):formatCalendarDate(target.fault?.datum)}</span></div>}
    </Section>
    {isTrip?<Section title={closing?"Povratak":"Izlazak"}><div className="bk-fields">
      <EventDateTimePicker id="op-trip-time" label={closing?"Datum i vrijeme povratka":"Datum i vrijeme izlaska"} required wide
        value={parseLocalDateTime(form[closing?"povratak":"izlazak"])} onChange={date=>change(closing?"povratak":"izlazak",date?localDateTime(date):"")}
        minDate={closing?parseLocalDateTime(target?.trip?.izlazak):null} open={clockOpen} onOpen={()=>setClockOpen(true)} onClose={()=>setClockOpen(false)} disabled={busy}/>
      {clockOpen&&<p className="bk-help bk-wide" role="status">Potvrdi ili odustani od odabira vremena prije spremanja.</p>}
      {closing&&<Field label="Početna kilometraža (km)"><input value={target?.trip?.kmOd??""} readOnly placeholder="Nije evidentirano" aria-describedby="op-trip-start-km-help"/><small className="bk-help" id="op-trip-start-km-help">Upisana pri izlasku vozila; nije moguće mijenjati.</small></Field>}
      <Field label={closing?"Završna kilometraža (km)":"Početna kilometraža (km)"}>{field(closing?"kmDo":"kmOd",{inputMode:"decimal"})}</Field>
      {!closing&&<><Field label="Vozač" required><MemberSelect members={members} value={form.clanId} onChange={v=>change("clanId",v)} required disabled={busy}/></Field><Field label="Svrha izlaska" required>{field("svrha",{required:true,maxLength:240})}</Field><Field label="Poveži postojeći događaj" wide><select value={form.eventId} onChange={e=>change("eventId",e.target.value)} disabled={busy}><option value="">Bez povezanog događaja</option>{eventOptions.map(e=><option key={e.id} value={e.id}>{e.naziv||e.naslov||e.aktivnostNaziv||"Događaj"}</option>)}</select></Field></>}
      <Field label="Napomena" wide>{field("napomena",{maxLength:1200})}</Field>
    </div><p className="bk-help">Izlazak nije novi događaj i ne povećava broj intervencija. Povratak ne mijenja status kvara vozila.</p></Section>:<Section title={closing?"Podaci o popravku":"Podaci o kvaru"}><div className="bk-fields">
      <Field label={closing?"Datum popravka":"Datum prijave"} required>{field("datum",{type:"date",required:true})}</Field>
      <Field label={closing?"Član koji je izvršio popravak":"Član koji je prijavio kvar"}><MemberSelect members={members} value={form.clanId} onChange={v=>change("clanId",v)} disabled={busy}/></Field>
      {!closing&&<Field label="Stanje" required><select value={form.stanje} onChange={e=>change("stanje",e.target.value)} disabled={busy}>{(isVehicle?["Neispravno","U servisu","Izvan uporabe"]:["Neispravno","Za servis"]).map(s=><option key={s}>{s}</option>)}</select></Field>}
      {closing&&<><Field label="Trošak popravka (€)">{field("trosak",{inputMode:"decimal",placeholder:"0,00"})}</Field>{!isVehicle&&target?.module==="inventar"&&<Field label="Status nakon popravka" required><select value={form.status} onChange={e=>change("status",e.target.value)} disabled={busy}>{["Na skladištu","U uporabi","Zaduženo"].map(s=><option key={s}>{s}</option>)}</select></Field>}</>}
      <Field label={closing?"Opis popravka":"Opis kvara"} required wide><textarea rows={4} required maxLength={1200} value={form.opis} onChange={e=>change("opis",e.target.value)} disabled={busy}/></Field>
    </div><p className="bk-help">{closing?"Spremanjem se zatvara otvoreni kvar. Aktivna zaduženja i povratci ostaju zasebni.":isVehicle?"Vozilo s otvorenim kvarom nije dostupno za novi izlazak. Aktivni izlazak ostaje evidentiran do povratka.":"Oprema s otvorenim kvarom nije dostupna za nova zaduženja; postojeće posudbe ostaju u evidenciji."}</p></Section>}
  </BookModal>;
}
