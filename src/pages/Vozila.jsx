import FilterDisclosure from "../components/FilterDisclosure";
import useActiveOrg from "../hooks/useActiveOrg";
import {mayDelete,mayView,mayEdit} from "./permissionsUtils";
import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { collection, doc, getDocsFromServer, query, where, limit, runTransaction, serverTimestamp } from "firebase/firestore";
import { db } from "../lib/firebase";
import { VozilaAPI, DogadajiAPI } from "../services/db";
import { observeAssets } from "../services/inventar";
import { DEFAULT_WARNING_DAYS, formatCalendarDate } from "./calendarDates";
import {
  VEHICLE_TYPES, VEHICLE_STATUSES, VEHICLE_SPEC_FIELDS, VEHICLE_SPEC_ABSENT, vehicleSpecDisplay, vehicleForm, vehiclePayload, vehicleRequiredOk, vehicleLabel,
  vehicleStatusTone, vehicleDeadlines, vehicleSummary, filterVehicles, vehicleReferences, vehicleRoute,
} from "./vozilaUtils";
import "./Vozila.css";
import {OperationalSection} from "../components/OperationalUI";
import {currentFault,currentTrip,vehicleAvailable,vehicleFaultStatus} from "./operativaUtils";
import {orgRoute} from "./insightsUtils";
import useBookData from "../hooks/useBookData";
import {STATE_COLLECTIONS,currentOdometer,serviceDeadline,numberLabel} from "./vehicleLedgerUtils";

const emptyFilters = { search:"", type:"", status:"", health:"", deadline:"" };
const emptyRefs = { events:0, assets:0, activeAssets:0 };
const uniqueOptions = (defaults, rows, key) => [...new Set([...defaults, ...rows.map(v => v[key]).filter(Boolean)])];
const display = (value) => value === "" || value == null ? "—" : value;

function Badge({ tone, children }) {
  return <span className={`vc-badge vc-${tone}`}><i aria-hidden="true"/>{children}</span>;
}
function Field({ label, form, setForm, name, children, required = false, ...props }) {
  const fieldProps = {
    name, required, value:form[name], onChange:event => setForm(prev => ({ ...prev, [name]:event.target.value })), ...props,
  };
  return <label className="vc-field"><span>{label}{required && <b> *</b>}</span>
    {children ? <select {...fieldProps}>{children}</select> : name === "napomena" ? <textarea {...fieldProps} rows={3}/> : <input {...fieldProps}/>}
  </label>;
}

function VehicleEditor({ vehicle, vehicles, close, save }) {
  const [form,setForm] = useState(() => vehicleForm(vehicle || {}));
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const busyRef = useRef(false);
  const dialog = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    dialog.current?.querySelector("[name=tip]")?.focus();
    const onKey = (event) => {
      if (event.key === "Escape" && !busyRef.current) close();
      if (event.key === "Tab") {
        const elements = [...(dialog.current?.querySelectorAll("button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)") || [])];
        const first=elements[0],last=elements[elements.length-1];
        if(event.shiftKey && document.activeElement===first){event.preventDefault();last?.focus();}
        else if(!event.shiftKey && document.activeElement===last){event.preventDefault();first?.focus();}
      }
    };
    document.addEventListener("keydown",onKey);
    return () => { document.removeEventListener("keydown",onKey); if(previous?.isConnected) previous.focus(); };
  },[close]);

  async function submit(event) {
    event.preventDefault();
    if (busyRef.current) return;
    setError("");
    busyRef.current = true;
    setBusy(true);
    try {
      const payload = vehiclePayload(form,vehicle || {});
      await save(payload);
    } catch (e) {
      setError(e?.message || "Spremanje nije uspjelo. Provjeri vezu i pokušaj ponovno.");
      setBusy(false); busyRef.current=false;
    }
  }
  const common={form,setForm,disabled:busy};
  const types=uniqueOptions(VEHICLE_TYPES,vehicles,"tip");
  const statuses=uniqueOptions(VEHICLE_STATUSES,vehicles,"status");
  return <div className="vc-overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!busyRef.current)close();}}>
    <form className="vc-modal" role="dialog" aria-modal="true" aria-labelledby="vc-modal-title" ref={dialog} onSubmit={submit}>
      <header className="vc-modal-header"><div><h3 id="vc-modal-title">{vehicle?"Uredi vozilo":"Dodaj vozilo"}</h3><p>Polja sa zvjezdicom su obavezna.</p></div><button className="vc-quiet vc-close" type="button" aria-label="Zatvori" disabled={busy} onClick={close}>×</button></header>
      <div className="vc-modal-body">
        <section className="vc-form-section">
          <h4>Podaci o vozilu</h4>
          <div className="vc-field-grid">
            <Field {...common} label="Tip vozila" name="tip" required><option value="">Odaberi tip</option>{types.map(t=><option key={t}>{t}</option>)}</Field>
            <Field {...common} label="Model / marka" name="model" required placeholder="Npr. MAN TGM"/>
            <Field {...common} label="Registracija" name="registracija" required placeholder="Registracijska oznaka"/>
            <Field {...common} label="Status" name="status" required><option value="">Odaberi status</option>{statuses.map(s=><option key={s}>{s}</option>)}</Field>
            <Field {...common} label="Interna oznaka / naziv" name="oznaka" placeholder="Npr. Navalno 1"/>
            <Field {...common} label="Godina proizvodnje" name="godina" inputMode="numeric" placeholder="Godina"/>
            <Field {...common} label="Kilometraža (km)" name="kilometraza" inputMode="numeric" placeholder="Stanje kilometarsata"/>
          </div>
        </section>
        <section className="vc-form-section"><h4>Voda, pjenilo i pumpa</h4>
          <div className="vc-field-grid">
            {VEHICLE_SPEC_FIELDS.map(spec=>{
              const absent=form[spec.key]===VEHICLE_SPEC_ABSENT;
              return <div key={spec.key} className="vc-spec-field">
                <Field {...common} label={spec.label} name={spec.key} placeholder={spec.placeholder} disabled={busy||absent} maxLength={140}/>
                <label className="vc-spec-absent"><input type="checkbox" checked={absent} disabled={busy} onChange={e=>setForm(prev=>({...prev,[spec.key]:e.target.checked?VEHICLE_SPEC_ABSENT:""}))}/>{spec.absentLabel}</label>
              </div>;
            })}
          </div>
        </section>
        <section className="vc-form-section"><h4>Registracija i održavanje</h4>
          <div className="vc-field-grid">
            <Field {...common} label="Datum tehničkog pregleda" name="tehnicki" type="date"/>
            <Field {...common} label="Registracija vrijedi do" name="registracijaVrijediDo" type="date"/>
            <Field {...common} label="Datum servisa" name="servis" type="date"/>
            <Field {...common} label="Sljedeći servis" name="sljedeciServis" type="date"/>
          </div>
          <p>Rokove upiši prema stvarnim dokumentima i planu održavanja. Aplikacija upozorava {DEFAULT_WARNING_DAYS} dana prije isteka.</p>
        </section>
        <section className="vc-form-section"><h4>Napomene</h4><Field {...common} label="Napomena" name="napomena" placeholder="Dodatni podaci o vozilu i održavanju"/></section>
        {error&&<div className="vc-error" role="alert">{error}</div>}
      </div>
      <footer className="vc-modal-footer">
        <button type="button" className="vc-quiet" onClick={close} disabled={busy}>Odustani</button>
        <button type="submit" className="vc-primary" disabled={busy||!vehicleRequiredOk(form)}>{busy?"Spremanje…":vehicle?"Spremi izmjene":"Dodaj vozilo"}</button>
      </footer>
    </form>
  </div>;
}

function Deadline({ deadline }) {
  return <div className="vc-deadline"><span>{deadline.title}</span><strong>{formatCalendarDate(deadline.date)}</strong><Badge tone={deadline.code}>{deadline.code === "missing" ? deadline.label : deadline.code === "valid" ? "Važeći rok" : deadline.days === 0 ? "Rok danas" : deadline.code === "expired" ? "Rok prošao" : deadline.days === 1 ? "Rok sutra" : `Za ${deadline.days} dana`}</Badge></div>;
}

function VehicleCard({ vehicle, orgId, refs, eventsReady, assetsReady, onEdit, onDelete, deleting, today, mileageState, maintenanceState, ledgerReady }) {
  const session=useActiveOrg(),canDelete=mayDelete(session,"vozila"),canEdit=mayEdit(session,"vozila");
  const odometer=ledgerReady?currentOdometer(vehicle,mileageState,maintenanceState):null;
  const due=serviceDeadline(vehicle,mileageState,maintenanceState,today);
  const deadlines = vehicleDeadlines({...vehicle,sljedeciServis:due.date},today);
  const linked = !!mileageState || !!maintenanceState || refs.events > 0 || refs.assets > 0 || !!vehicle.operativniIzlasci?.length || !!vehicle.operativniKvarovi?.length;
  const trip=currentTrip(vehicle),fault=currentFault(vehicle);
  const operation=kind=>orgRoute(orgId,"vozila",{vozilo:vehicle.id,operativa:kind,izvor:"vozila",stavka:vehicle.id});
  return <article className="vc-card">
    <header className="vc-card-header">
      <div className="vc-vehicle-title"><span>{display(vehicle.tip)}</span><h3>{vehicle.oznaka || vehicle.model || "Vozilo"}</h3>{vehicle.oznaka&&<p>{vehicle.model}</p>}<span className="vc-plate">{display(vehicle.registracija)}</span></div>
      <div className="vc-operation-badges"><Badge tone={vehicleStatusTone(vehicle.status)}>{vehicle.status || "Bez statusa"}</Badge>{trip&&<Badge tone="soon">Na terenu</Badge>}</div>
    </header>
    <div className="vc-information">
      <div><span>Godina</span><strong>{display(vehicle.godina)}</strong></div>
      <div><span>Kilometraža</span><strong>{odometer!==null?numberLabel(odometer)+" km":"—"}</strong></div>
      <div><span>Tehnički pregled</span><strong>{formatCalendarDate(vehicle.tehnicki)}</strong></div>
      <div><span>Datum servisa</span><strong>{formatCalendarDate(vehicle.servis)}</strong></div>
    </div>
    <div className="vc-information vc-spec-information">
      {VEHICLE_SPEC_FIELDS.map(spec=><div key={spec.key}><span>{spec.label}</span><strong>{vehicleSpecDisplay(vehicle[spec.key])}</strong></div>)}
    </div>
    <div className="vc-deadlines">{deadlines.map(d=><Deadline key={d.key} deadline={d}/>)}</div>
    <div className="vc-links">
      {mayView(session,"kilometraza")&&<Link to={vehicleRoute(orgId,"kilometar-knjizica",vehicle.id)}><span>Kilometar knjižica</span><strong><span>Prikaži vožnje ›</span></strong></Link>}
      {mayView(session,"odrzavanjeVozila")&&<Link to={vehicleRoute(orgId,"odrzavanje-vozila",vehicle.id)}><span>Održavanje vozila</span><strong><span>{due.remaining!==null?(due.remaining<=0?"Servisni rok dosegnut":numberLabel(due.remaining)+" km do servisa"):"Prikaži servise"} ›</span></strong></Link>}
      <Link to={vehicleRoute(orgId,"inventura",vehicle.id)}><span>Oprema u vozilu</span><strong>{assetsReady?refs.assets:"—"}<span> stavki ›</span></strong></Link>
      <Link to={vehicleRoute(orgId,"dogadaji",vehicle.id)}><span>Događaji s vozilom</span><strong>{eventsReady?refs.events:"—"}<span> zapisa ›</span></strong></Link>
      <Link to={vehicleRoute(orgId,"kontrolna-knjiga",vehicle.id)}><span>Kontrolna knjiga</span><strong><span>Prikaži zapise ›</span></strong></Link>
      <Link to={vehicleRoute(orgId,"knjiga-zaduzenja",vehicle.id)}><span>Zaduženja vozila</span><strong><span>Prikaži opremu ›</span></strong></Link>
    </div>
    {vehicle.napomena&&<p className="vc-note">{vehicle.napomena}</p>}
    <div className="vc-operation-links">
      {trip?<Link to={operation("tripEnd")}>Povratak vozila ›</Link>:vehicleAvailable(vehicle)&&<Link to={operation("tripStart")}>Evidentiraj izlazak ›</Link>}
      {!fault&&<Link to={operation("faultStart")}>Prijavi kvar ›</Link>}
      {(fault||["Neispravno","U servisu","Izvan uporabe"].includes(vehicle.status))&&<Link to={operation("faultEnd")}>Evidentiraj popravak ›</Link>}
      <Link to={operation("history")}>Operativna povijest ›</Link>
    </div>
    <footer className="vc-card-footer">
      {linked&&<span className="vc-linked-hint">Povezano s evidencijom</span>}
      <button className="vc-quiet" type="button" disabled={!canEdit||!!deleting} onClick={()=>onEdit(vehicle)}>Uredi</button>
      <button className="vc-danger" type="button" disabled={!canDelete||!!deleting||linked||!assetsReady||!eventsReady||!ledgerReady}
        title={linked?"Vozilo je povezano s opremom ili događajima. Umjesto brisanja odaberi Izvan uporabe.":undefined} onClick={()=>onDelete(vehicle)}>{deleting===vehicle.id?"Brisanje…":"Obriši"}</button>
    </footer>
  </article>;
}

function VehicleWorkspace({ orgId }) {
  const [params,setParams]=useSearchParams();
  const {data:ledgerData,ready:ledgerReady,error:ledgerError}=useBookData(orgId,STATE_COLLECTIONS);
  const mileageFor=id=>ledgerData.kilometrazaStanje?.find(s=>s.id===id);
  const maintenanceFor=id=>ledgerData.odrzavanjeStanje?.find(s=>s.id===id);
  const linkedVehicle=params.get("vozilo")||"";
  const [vehicles,setVehicles]=useState([]);
  const [events,setEvents]=useState([]);
  const [assets,setAssets]=useState([]);
  const [loaded,setLoaded]=useState(false);
  const [eventsReady,setEventsReady]=useState(false);
  const [assetsReady,setAssetsReady]=useState(false);
  const [error,setError]=useState("");
  const [linkError,setLinkError]=useState("");
  const [filters,setFilters]=useState(emptyFilters);
  const [editor,setEditor]=useState(null);
  const [deleting,setDeleting]=useState("");
  const deleteRef=useRef(false);
  const close=useCallback(()=>setEditor(null),[]);

  useEffect(()=>{
    if(!orgId)return;
    let active=true;
    const stops=[];
    const watch=async(api,onRows,onError)=>{
      try {
        const initial=await api.listOnce(orgId);
        if(!active)return;
        onRows(initial);
        const stop=await api.subscribe(orgId,rows=>{if(active)onRows(rows);});
        if(active)stops.push(stop);else stop?.();
      } catch {
        if(active)onError();
      }
    };
    watch(VozilaAPI,rows=>{setVehicles(rows);setLoaded(true);},()=>{setLoaded(true);setError("Učitavanje vozila nije uspjelo. Osvježi stranicu.");});
    watch(DogadajiAPI,rows=>{setEvents(rows);setEventsReady(true);},()=>{setEventsReady(false);setLinkError("Nije moguće učitati povezane događaje.");});
    const stopAssets=observeAssets(db,orgId,rows=>{if(active){setAssets(rows);setAssetsReady(true);}},()=>{if(active){setAssetsReady(false);setLinkError("Nije moguće učitati svu povezanu opremu.");}});
    return()=>{active=false;stops.forEach(stop=>stop?.());stopAssets();};
  },[orgId]);

  const today=new Date();
  const references=useMemo(()=>vehicleReferences(events,assets),[events,assets]);
  const summary=vehicleSummary(vehicles,today);
  const filtered=filterVehicles(vehicles,filters,today).filter(v=>!linkedVehicle||v.id===linkedVehicle);
  const statuses=uniqueOptions(VEHICLE_STATUSES,vehicles,"status");
  const types=uniqueOptions([],vehicles,"tip").sort((a,b)=>a.localeCompare(b,"hr"));
  const filter=(key,value)=>setFilters(prev=>({...prev,[key]:value}));
  const clear=()=>{setFilters(emptyFilters);const next=new URLSearchParams(params);next.delete("vozilo");setParams(next,{replace:true});};

  const save=async(payload)=>{
    if(editor?.vehicle?.id){
      const ref=doc(db,"orgs",orgId,"vozila",editor.vehicle.id);
      await runTransaction(db,async tx=>{
        const snap=await tx.get(ref);if(!snap.exists())throw Error("Vozilo više ne postoji.");
        const row=snap.data();
        if(currentFault(row)&&payload.status!==row.status)throw Error("Vozilo ima otvoren kvar. Evidentiraj popravak prije promjene statusa.");
        if(vehicleFaultStatus(row)!==vehicleFaultStatus({...row,...payload}))throw Error("Promjenu neispravnosti evidentiraj kroz prijavu kvara ili popravka.");
        if(currentTrip(row)&&String(payload.kilometraza??"")!==String(row.kilometraza??""))throw Error("Kilometražu ažuriraj pri povratku vozila.");
        if(editor.vehicle.updatedAt&&row.updatedAt&&!row.updatedAt.isEqual(editor.vehicle.updatedAt))throw Error("Vozilo je u međuvremenu izmijenjeno. Ponovno otvori uređivanje.");
        tx.update(ref,{...payload,updatedAt:serverTimestamp()});
      });
    }
    else await VozilaAPI.create(orgId,payload);
    close();
  };
  async function remove(vehicle) {
    if(deleteRef.current || !ledgerReady || mileageFor(vehicle.id) || maintenanceFor(vehicle.id) || !eventsReady || !assetsReady || references.get(vehicle.id)?.events || references.get(vehicle.id)?.assets || vehicle.operativniIzlasci?.length || vehicle.operativniKvarovi?.length)return;
    if(!window.confirm(`Trajno obrisati vozilo ${vehicleLabel(vehicle)}? Ako je vozilo izašlo iz uporabe, preporučuje se promjena statusa radi očuvanja evidencije.`))return;
    deleteRef.current=true;setDeleting(vehicle.id);setError("");
    try {
      // Provjeri svježe veze neposredno prije brisanja; ne briši dokumente opreme ili događaja.
      const [eventSnap,assetSnap,loanSnap,controlSnap]=await Promise.all([
        getDocsFromServer(query(collection(db,"orgs",orgId,"dogadaji"),where("vozila","array-contains",vehicle.id),limit(1))),
        getDocsFromServer(query(collection(db,"orgs",orgId,"inventar"),where("voziloId","==",vehicle.id),limit(1))),
        getDocsFromServer(query(collection(db,"orgs",orgId,"zaduzenja"),where("voziloId","==",vehicle.id),limit(1))),
        getDocsFromServer(collection(db,"orgs",orgId,"kontrolnaKnjiga")),
      ]);
      if(!eventSnap.empty||!assetSnap.empty||!loanSnap.empty||controlSnap.docs.some(d=>{const r=d.data();return r.voziloId===vehicle.id||(Array.isArray(r.unosi)&&r.unosi.some(e=>e.voziloId===vehicle.id));})){setError("Vozilo je povezano s drugim zapisima. Promijeni status u Izvan uporabe.");return;}
      const ref=doc(db,"orgs",orgId,"vozila",vehicle.id);
      await runTransaction(db,async tx=>{
        const snap=await tx.get(ref);if(!snap.exists())throw Error("Vozilo više ne postoji.");
        if(snap.data().operativniIzlasci?.length||snap.data().operativniKvarovi?.length)throw Error("Vozilo ima operativnu povijest.");
        tx.delete(ref);
      });
    }catch{setError("Brisanje nije uspjelo ili veze nisu dostupne. Pokušaj ponovno.");}
    finally{deleteRef.current=false;setDeleting("");}
  }

  const statCards=[
    {label:"Ukupno vozila",value:summary.total,tone:"neutral",hint:"Vozila u evidenciji",filter:{}},
    {label:"Raspoloživo",value:vehicles.filter(vehicleAvailable).length,tone:"valid",hint:"Operativno i u postaji",filter:{health:"available"}},
    {label:"Na terenu",value:vehicles.filter(currentTrip).length,tone:"soon",hint:"Aktivni izlasci",filter:{health:"terrain"}},
    {label:"Nije operativno",value:summary.unavailable,tone:"expired",hint:"Ostali statusi vozila",filter:{health:"unavailable"}},
    {label:"Rokovi za provjeru",value:summary.due,tone:"soon",hint:`Istekli ili unutar ${DEFAULT_WARNING_DAYS} dana`,filter:{deadline:"attention"}},
  ];
  return <div className="ft-vehicles">
    <header className="vc-page-header"><div><h2>Vozila</h2><p>Vozni park, registracije, održavanje i povezana oprema.</p></div><button className="vc-primary" disabled={!loaded||!orgId} onClick={()=>setEditor({vehicle:null})}>+ Dodaj vozilo</button></header>
    <div className="vc-stats">{statCards.map(stat=><button type="button" key={stat.label} className={`vc-stat vc-stat-${stat.tone}`} onClick={()=>setFilters({...emptyFilters,...stat.filter})}><span><i aria-hidden="true"/>{stat.label}</span><strong>{loaded?stat.value:"—"}</strong><small>{stat.hint}</small></button>)}</div>
    {error&&<div className="vc-error" role="alert">{error}</div>}
    {ledgerError&&<div className="vc-error" role="alert">{ledgerError}</div>}
    {linkError&&<div className="vc-error" role="alert">{linkError} Broj povezanih zapisa nije potpun.</div>}
    <OperationalSection orgId={orgId} scope="vehicles" linkedId={linkedVehicle}/>
    <section className="vc-panel">
      <header className="vc-panel-header"><h3>Vozni park</h3><span>{loaded?`${filtered.length} od ${vehicles.length} vozila`:"Učitavanje…"}</span></header>
<FilterDisclosure active={[...Object.values(filters),linkedVehicle].filter(Boolean).length} onClear={clear}>
      <div className="vc-filters">
        <label className="vc-search"><span>Pretraži</span><input type="search" value={filters.search} onChange={e=>filter("search",e.target.value)} placeholder="Model, registracija, oznaka…"/></label>
        <label><span>Tip vozila</span><select value={filters.type} onChange={e=>filter("type",e.target.value)}><option value="">Svi tipovi</option>{types.map(type=><option key={type}>{type}</option>)}</select></label>
        <label><span>Status</span><select value={filters.health?"@"+filters.health:filters.status} onChange={e=>setFilters(prev=>({...prev,status:e.target.value.startsWith("@")?"":e.target.value,health:e.target.value.startsWith("@")?e.target.value.slice(1):""}))}><option value="">Svi statusi</option><option value="@unavailable">Nije operativno</option><option value="@available">Raspoloživo</option><option value="@terrain">Na terenu</option>{statuses.map(status=><option key={status}>{status}</option>)}</select></label>
        <label><span>Rokovi</span><select value={filters.deadline} onChange={e=>filter("deadline",e.target.value)}><option value="">Svi rokovi</option><option value="attention">Za provjeru</option><option value="soon">Istječe uskoro</option><option value="expired">Rok prošao</option><option value="missing">Nije upisan</option><option value="valid">Važeći rok</option></select></label>
      </div>
</FilterDisclosure>
      {!loaded?<div className="vc-empty">Učitavanje vozila…</div>:!filtered.length?<div className="vc-empty"><strong>{vehicles.length?"Nema rezultata":"Još nema vozila"}</strong><p>{vehicles.length?"Promijeni kriterije ili očisti filtre.":"Dodaj prvo vozilo u evidenciju društva."}</p><button className="vc-quiet" onClick={vehicles.length?clear:()=>setEditor({vehicle:null})}>{vehicles.length?"Očisti filtre":"Dodaj vozilo"}</button></div>:<div className="vc-grid">{filtered.map(vehicle=><VehicleCard key={vehicle.id} vehicle={vehicle} orgId={orgId} refs={references.get(vehicle.id)||emptyRefs} eventsReady={eventsReady} assetsReady={assetsReady} onEdit={vehicle=>setEditor({vehicle})} onDelete={remove} deleting={deleting} today={today} ledgerReady={ledgerReady} mileageState={mileageFor(vehicle.id)} maintenanceState={maintenanceFor(vehicle.id)}/>)}</div>}
    </section>
    {editor&&<VehicleEditor vehicle={editor.vehicle} vehicles={vehicles} close={close} save={save}/>}
  </div>;
}

export default function Vozila(){
  const {orgId}=useParams();
  return <VehicleWorkspace key={orgId} orgId={orgId}/>;
}
