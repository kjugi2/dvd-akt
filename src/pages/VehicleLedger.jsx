import {useEffect,useMemo,useRef,useState} from "react";
import {Link,useSearchParams} from "react-router-dom";
import useActiveOrg from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import {db} from "../lib/firebase";
import FireTrackIcon from "../components/FireTrackIcon";
import {mayView,mayEdit,mayDelete} from "./permissionsUtils";
import {vehicleLabel,vehicleRoute} from "./vozilaUtils";
import {normalizeCalendarDate,formatCalendarDate,deadlineStatus} from "./calendarDates";
import {MILEAGE,MAINTENANCE,STATE_COLLECTIONS,TRIP_TYPES,SERVICE_TYPES,currentOdometer,numberLabel,moneyLabel,distance,ledgerPayload,sortLedger,filteredLedger,serviceDeadline,mergedMileage,operationalRepairs} from "./vehicleLedgerUtils";
import {createVehicleLedgerService} from "../services/vehicleLedger";
import "./VehicleLedger.css";

const api=createVehicleLedgerService(db);
const months=["Siječanj","Veljača","Ožujak","Travanj","Svibanj","Lipanj","Srpanj","Kolovoz","Rujan","Listopad","Studeni","Prosinac"];
const today=()=>normalizeCalendarDate(new Date());
const memberName=p=>[p.ime,p.prezime].filter(Boolean).join(" ");
const kmText=v=>v==null?"—":numberLabel(v)+" km";
const isMileage=m=>m===MILEAGE;

function Stat({label,value,unit,detail,icon}){
  return <div className="vl-stat"><div className="vl-stat-label"><FireTrackIcon name={icon} size={15}/>{label}</div><strong>{value}{unit&&<small> {unit}</small>}</strong><div className="vl-sub">{detail}</div></div>;
}
function Notice({children,error=false}){return <div className={error?"vl-error":"vl-warning"} role={error?"alert":undefined}><FireTrackIcon name="warning"/><div>{children}</div></div>;}
function Field({label,children,wide=false}){return <label className={wide?"vl-field vl-wide":"vl-field"}><span>{label}</span>{children}</label>;}
function Editor({module,vehicle,initial,odo,people,events,busy,error,onClose,onSave}){
  const mileage=isMileage(module);
  const [form,setForm]=useState(()=>({
    date:initial?.date||today(),type:initial?.type||(mileage?"Redovna vožnja":"Servis"),description:initial?.description||"",note:initial?.note||"",
    fromKm:initial?.fromKm??odo??"",toKm:initial?.toKm??"",driverId:people.some(p=>p.id===initial?.driverId)?initial.driverId:"",driverName:initial?.driverName||"",
    eventId:events.some(e=>e.id===initial?.eventId)?initial.eventId:"",km:initial?.km??odo??"",provider:initial?.provider||"",
    cost:initial?.costCents==null?"":(initial.costCents/100).toFixed(2),nextKm:initial?.nextKm??"",nextDate:initial?.nextDate||"",
  }));
  const change=(name,value)=>setForm(f=>({...f,[name]:value}));
  const field=(name,props={})=><input {...props} disabled={busy} value={form[name]} onChange={e=>change(name,e.target.value)}/>;
  const diff=distance(form.fromKm,form.toKm);
  const eventOptions=events.filter(e=>Array.isArray(e.vozila)&&e.vozila.includes(vehicle.id));
  const kmProps={type:"number",min:0,max:9999999,step:1,required:true,inputMode:"numeric"};
  return <form className="vl-panel vl-editor" onSubmit={e=>{e.preventDefault();onSave(form);}}>
    <div className="vl-panel-head"><h3>{initial?"Uredi zapis":mileage?"Novi zapis kilometara":"Novi zapis održavanja"}</h3><button type="button" className="vl-button" disabled={busy} onClick={onClose}>Zatvori</button></div>
    <div className="vl-form-grid">
      <Field label="Datum *">{field("date",{type:"date",required:true,max:today()})}</Field>
      {mileage?<><Field label="Vozač / član">{people.length>0?<select value={form.driverId} onChange={e=>change("driverId",e.target.value)} disabled={busy}><option value="">Ručni unos vozača</option>{people.map(p=><option key={p.id} value={p.id}>{memberName(p)}</option>)}</select>:field("driverName",{required:true,placeholder:"Ime i prezime vozača",maxLength:150})}</Field>
        {people.length>0&&!form.driverId&&<Field label="Ime i prezime vozača *">{field("driverName",{required:true,maxLength:150})}</Field>}
        <Field label="Početno stanje (km) *">{field("fromKm",kmProps)}</Field>
        <Field label="Završno stanje (km) *">{field("toKm",kmProps)}</Field>
      </>:<><Field label="Izvršitelj / servis *">{field("provider",{required:true,maxLength:180,placeholder:"Servis ili član društva"})}</Field><Field label="Stanje pri održavanju (km) *">{field("km",kmProps)}</Field><Field label="Trošak (€)">{field("cost",{type:"number",min:0,step:"0.01",placeholder:"0,00"})}</Field></>}
      <Field label={mileage?"Svrha vožnje *":"Vrsta održavanja *"}><select disabled={busy} value={form.type} onChange={e=>change("type",e.target.value)}>{(mileage?TRIP_TYPES:SERVICE_TYPES).map(t=><option key={t}>{t}</option>)}</select></Field>
      {mileage&&eventOptions.length>0&&<Field label="Poveži događaj (nije obavezno)"><select disabled={busy} value={form.eventId} onChange={e=>change("eventId",e.target.value)}><option value="">Bez događaja</option>{eventOptions.map(e=><option key={e.id} value={e.id}>{e.naziv||e.naslov||e.aktivnostNaziv||"Događaj"}</option>)}</select></Field>}
      <Field label={mileage?"Relacija / opis *":"Opis rada *"} wide>{field("description",{required:true,maxLength:500,placeholder:mileage?"Npr. Petrovsko – Krapina – Petrovsko":"Npr. zamjena ulja motora i filtara"})}</Field>
      {!mileage&&<><Field label="Sljedeći servis (km)">{field("nextKm",{type:"number",min:0,max:9999999,step:1})}</Field><Field label="Sljedeći servis (datum)">{field("nextDate",{type:"date"})}</Field></>}
      <Field label="Napomena" wide>{field("note",{maxLength:1000,placeholder:"Dodatne informacije"})}</Field>
    </div>
    {mileage&&<div className="vl-calc"><span>Prijeđeno (automatski)</span><strong>{kmText(diff)}</strong></div>}
    {error&&<Notice error>{error}</Notice>}
    <div className="vl-form-actions"><button type="button" className="vl-button" disabled={busy} onClick={onClose}>Odustani</button><button type="submit" className="vl-button vl-primary" disabled={busy}>{busy?"Spremanje…":"Spremi zapis"}</button></div>
  </form>;
}

export default function VehicleLedger({module}){
  const session=useActiveOrg(),{orgId}=session,mileage=isMileage(module),canEdit=mayEdit(session,module),canDelete=mayDelete(session,module);
  const [params,setParams]=useSearchParams();
  const names=["vozila",module,...STATE_COLLECTIONS,...(mayView(session,"clanovi")&&mileage?["clanovi"]:[]),...(mayView(session,"dogadaji")&&mileage?["dogadaji"]:[])];
  const {data,readyBy,error:loadError}=useBookData(orgId,names);
  const vehicles=useMemo(()=>[...(data.vozila||[])].sort((a,b)=>vehicleLabel(a).localeCompare(vehicleLabel(b),"hr")),[data.vozila]);
  const [selection,setSelection]=useState(()=>params.get("vozilo")||"");
  const [year,setYear]=useState(String(new Date().getFullYear())),[month,setMonth]=useState("");
  const [editor,setEditor]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
  const guard=useRef(false);
  const vehicle=vehicles.find(v=>v.id===selection)||vehicles[0],vehicleId=vehicle?.id;
  useEffect(()=>{setEditor(null);setError("");setMessage("");},[vehicleId,module,orgId]);
  useEffect(()=>{const id=params.get("vozilo");if(id)setSelection(id);},[params.get("vozilo")]);
  useEffect(()=>{if(!canEdit)setEditor(null);},[canEdit]);
  const mileageState=data.kilometrazaStanje?.find(s=>s.id===vehicleId),maintenanceState=data.odrzavanjeStanje?.find(s=>s.id===vehicleId);
  const ready=["vozila",module,...STATE_COLLECTIONS].every(k=>readyBy[k]),odo=ready?currentOdometer(vehicle,mileageState,maintenanceState):null;
  const manual=(data[module]||[]).filter(r=>r.vehicleId===vehicleId);
  const merged=mileage?mergedMileage(vehicle,manual):{rows:[...manual,...operationalRepairs(vehicle)],conflict:false};
  const years=[...new Set([String(new Date().getFullYear()),...merged.rows.map(r=>r.date?.slice(0,4)).filter(Boolean)])].sort().reverse();
  const rows=sortLedger(filteredLedger(merged.rows,vehicleId,year,month),module);
  const totalKm=rows.reduce((n,r)=>n+(r.distance||0),0),cost=rows.reduce((n,r)=>n+(r.costCents||0),0);
  const due=serviceDeadline(vehicle,mileageState,maintenanceState),registration=deadlineStatus(vehicle?.registracijaVrijediDo);
  const missingKmTrips=mileage&&(vehicle?.operativniIzlasci||[]).filter(t=>t.povratak&&distance(t.kmOd,t.kmDo)===null).length;
  function choose(id){setSelection(id);const next=new URLSearchParams(params);next.set("vozilo",id);setParams(next,{replace:true});}
  const open=(row=null)=>{setError("");setMessage("");setEditor({row});};
  async function save(form){
    if(!canEdit||!vehicle||!ready||guard.current)return;
    guard.current=true;setBusy(true);setError("");setMessage("");
    try{
      const payload=ledgerPayload(module,form,vehicle,data.clanovi||[],data.dogadaji||[]);
      if(editor.row){
        // Keep existing linked snapshots if the user's current permissions do not include those lists.
        if(mileage&&!mayView(session,"clanovi")&&payload.driverName===editor.row.driverName)payload.driverId=editor.row.driverId||"";
        if(mileage&&!mayView(session,"dogadaji")){payload.eventId=editor.row.eventId||"";payload.eventName=editor.row.eventName||"";}
        await api.update(orgId,module,editor.row,payload);
      }else await api.create(orgId,module,payload);
      setYear(payload.date.slice(0,4));setMonth("");setEditor(null);setMessage("Zapis je spremljen.");
    }catch(e){setError(e.code==="permission-denied"?"Spremanje odbijeno. Provjeri dozvole i jesu li nova pravila učitana.":e.message||"Spremanje nije uspjelo.");}
    finally{guard.current=false;setBusy(false);}
  }
  async function remove(row){
    if(!canDelete||guard.current||!window.confirm("Trajno obrisati ovaj zapis? Sažetak kilometara i troškova ponovno će se izračunati."))return;
    guard.current=true;setBusy(true);setError("");setMessage("");
    try{await api.remove(orgId,module,row);setMessage("Zapis je obrisan.");}catch(e){setError(e.message||"Brisanje nije uspjelo.");}finally{guard.current=false;setBusy(false);}
  }
  if(!mayView(session,module))return null;
  const sumLabel=year?(month?months[Number(month)-1]+" "+year+".":year+". godina"):"Sva razdoblja";
  const historyTitle=mileage?"Evidencija kilometara":"Povijest održavanja";
  return <div className="ft-vehicle-ledger">
    <header className="vl-heading"><div><h2>{mileage?"Kilometar knjižica":"Održavanje vozila"}</h2><p>{mileage?"Evidencija kretanja i prijeđenih kilometara vozila.":"Servisi, popravci, registracije i planirani rokovi."}</p></div>{canEdit&&<button type="button" className="vl-button vl-primary" disabled={!vehicle||!ready||busy||!!editor} onClick={()=>open()}><FireTrackIcon name="plus"/>{mileage?"Novi unos":"Dodaj održavanje"}</button>}</header>
    {loadError&&<Notice error>{loadError}</Notice>}
    {!ready?<div className="vl-panel vl-empty">{loadError?"Podaci nisu dostupni.":"Učitavanje evidencije…"}</div>:!vehicle?<div className="vl-panel vl-empty">Nema vozila u evidenciji. Dodaj vozilo u kartici Vozila.</div>:<>
      <section className="vl-vehicle"><div className="vl-vehicle-icon"><FireTrackIcon name="truck" size={23}/></div><div className="vl-vehicle-field"><label htmlFor="vl-vehicle">Odaberi vozilo</label><select id="vl-vehicle" value={vehicleId} disabled={busy} onChange={e=>choose(e.target.value)}>{vehicles.map(v=><option key={v.id} value={v.id}>{vehicleLabel(v)}</option>)}</select></div><span className={"vl-state "+(vehicle.status==="Operativno"?"vl-good":"vl-warn")}>{vehicle.status==="Operativno"?"U službi":vehicle.status||"Bez statusa"}</span><Link className="vl-link" to={vehicleRoute(orgId,"vozila",vehicleId)}>Podaci vozila ›</Link></section>
      {editor&&<Editor key={vehicleId+":"+(editor.row?.id||"new")} module={module} vehicle={vehicle} initial={editor.row} odo={odo} people={data.clanovi||[]} events={data.dogadaji||[]} busy={busy} error={error} onSave={save} onClose={()=>{setEditor(null);setError("");}}/>}
      {message&&<div className="vl-success" role="status">{message}</div>}{error&&!editor&&<Notice error>{error}</Notice>}
      <div className="vl-stats">
        <Stat label="Trenutačno stanje" value={numberLabel(odo)} unit={odo!==null?"km":""} detail="Zadnje evidentirano stanje" icon="gauge"/>
        {mileage?<><Stat label="Prijeđeno u razdoblju" value={merged.conflict?"—":numberLabel(totalKm)} unit={merged.conflict?"":"km"} detail={sumLabel} icon="truck"/><Stat label="Broj vožnji" value={numberLabel(rows.length)} detail="Odabrano razdoblje" icon="list"/></>:<><Stat label="Trošak u razdoblju" value={moneyLabel(cost)} detail={sumLabel+" · "+rows.length+" zapisa"} icon="document"/><Stat label="Do sljedećeg servisa" value={due.remaining===null?"—":numberLabel(Math.max(0,due.remaining))} unit={due.remaining===null?"":"km"} detail={due.target===null?"Kilometarski rok nije upisan":"Planirano na "+kmText(due.target)} icon="wrench"/></>}
      </div>
      {mileage?<>
        {merged.conflict&&<Notice>Zapisi kilometraže se preklapaju. Provjeri ručne vožnje i operativne izlaske prije zbrajanja kilometara.</Notice>}
        {!!missingKmTrips&&<Notice>{missingKmTrips} završenih izlazaka nema oba valjana stanja kilometarsata i nije uključeno u zbroj.</Notice>}
      </>:<>
        {["soon","expired"].includes(due.code)&&<Notice><strong>{due.code==="expired"?"Servisni rok je dosegnut ili prošao":"Približava se servis"}</strong><p>{due.remaining!==null?(due.remaining>0?"Preostalo "+kmText(due.remaining):"Kilometarski rok dosegnut ili prekoračen")+" · ":""}{due.date?formatCalendarDate(due.date):""}</p></Notice>}
        <section className="vl-panel"><div className="vl-panel-head"><h3>Sljedeći rokovi</h3></div><div className="vl-due-grid"><div className="vl-due"><FireTrackIcon name="wrench" size={22}/><div><span>Planirani servis</span><strong>{[due.target!==null?kmText(due.target):"",due.date?formatCalendarDate(due.date):""].filter(Boolean).join(" · ")||"Nije upisan"}</strong><small className={due.code==="valid"?"vl-good":"vl-warn"}>{due.remaining!==null?(due.remaining>=0?"Još "+kmText(due.remaining):"Rok prekoračen"):due.dateStatus.label}</small></div></div><div className="vl-due"><FireTrackIcon name="calendar" size={22}/><div><span>Registracija / tehnički</span><strong>{formatCalendarDate(vehicle.registracijaVrijediDo)}</strong><small className={registration.code==="valid"?"vl-good":"vl-warn"}>{registration.label}</small></div></div></div></section>
      </>}
      <section className="vl-panel">
        <div className="vl-panel-head"><div><h3>{historyTitle}</h3><p className="vl-sub">{rows.length} zapisa · {sumLabel}</p></div><div className="vl-filter"><select aria-label="Godina" value={year} onChange={e=>{setYear(e.target.value);if(!e.target.value)setMonth("");}}><option value="">Sve godine</option>{years.map(y=><option key={y} value={y}>{y}.</option>)}</select><select aria-label="Mjesec" value={month} disabled={!year} onChange={e=>setMonth(e.target.value)}><option value="">Svi mjeseci</option>{months.map((m,i)=><option key={m} value={String(i+1).padStart(2,"0")}>{m}</option>)}</select></div></div>
        <div className="vl-table-scroll"><table className="vl-table"><thead>{mileage?<tr><th>Datum / vozač</th><th>Svrha / relacija</th><th className="vl-num">Početni km</th><th className="vl-num">Završni km</th><th className="vl-num">Prijeđeno</th>{canEdit&&<th>Akcije</th>}</tr>:<tr><th>Datum</th><th>Vrsta / opis</th><th>Izvršitelj</th><th className="vl-num">Stanje (km)</th><th className="vl-num">Trošak</th>{canEdit&&<th>Akcije</th>}</tr>}</thead><tbody>
          {!rows.length?<tr><td colSpan={canEdit?6:5} className="vl-empty">Nema zapisa u odabranom razdoblju.</td></tr>:rows.map(r=><tr key={r.id}>
            <td>{formatCalendarDate(r.date)}{mileage&&<small>{r.driverName}</small>}</td>
            <td><strong>{r.type}</strong><small>{r.description}</small>{r.eventId&&mayView(session,"dogadaji")&&<Link className="vl-link" to={"/app/"+encodeURIComponent(orgId)+"/dogadaji?dogadaj="+encodeURIComponent(r.eventId)}>{r.eventName||"Događaj"} ›</Link>}{r.note&&<small>{r.note}</small>}{r.source&&<small className="vl-source">Iz operativne evidencije</small>}</td>
            {mileage?<><td className="vl-num">{numberLabel(r.fromKm)}</td><td className="vl-num">{numberLabel(r.toKm)}</td><td className="vl-num vl-distance">{kmText(r.distance)}</td></>:<><td>{r.provider}</td><td className="vl-num">{numberLabel(r.km)}</td><td className="vl-num">{moneyLabel(r.costCents)}</td></>}
            {canEdit&&<td>{r.source?<Link className="vl-link" to={vehicleRoute(orgId,"vozila",vehicleId)+"&operativa=history"}>Izvor ›</Link>:<div className="vl-row-actions"><button type="button" className="vl-link-button" disabled={busy||!!editor} onClick={()=>open(r)}>Uredi</button>{canDelete&&<button type="button" className="vl-link-button vl-delete" disabled={busy||!!editor} onClick={()=>remove(r)}>Obriši</button>}</div>}</td>}
          </tr>)}
        </tbody></table></div>
        <div className="vl-footer"><span>{rows.length} {mileage?"vožnji":"radova"}</span><strong>{mileage?"Ukupno: "+(merged.conflict?"provjeri zapise":kmText(totalKm)):"Ukupan trošak: "+moneyLabel(cost)}</strong></div>
      </section>
      <p className="vl-sub">{mileage?"Završeni izlasci s unesenom kilometražom prikazuju se automatski. Ne upisuj ih ponovno.":"Zatvoreni kvarovi vozila također su vidljivi iz operativne evidencije. Ne upisuj isti popravak ponovno."}</p>
    </>}
  </div>;
}
