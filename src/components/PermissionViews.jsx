import {BoardHighlights} from "./CommunicationCenter";
import InterventionLockAction from "./InterventionLockAction";
import useInterventionUnlock from "../hooks/useInterventionUnlock";
import {isInterventionLocked} from "../pages/interventionLockUtils";
import {useState} from "react";
import {Link} from "react-router-dom";
import useActiveOrg from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import {MODULES,LABELS,LEVELS,mayView,mayEdit,level,fullPage,DEPENDENCIES,mayViewYouth} from "../pages/permissionsUtils";
import {formatCalendarDate} from "../pages/calendarDates";
import {vehicleLabel,VEHICLE_SPEC_FIELDS,vehicleSpecDisplay} from "../pages/vozilaUtils";
import {INTERVENTION_CATALOG_ID,interventionCatalogState} from "../pages/interventionCatalog";
import {eventGroup,eventGroupLabel} from "../pages/dogadajiUtils";
import {displayMemberRole} from "../pages/clanoviUtils";
import {NEW_MODULES} from "../pages/expansionUtils";
import PlanningQuickAccess from "./PlanningQuickAccess";
import EquipmentQuickAccess from "./EquipmentQuickAccess";
import InterventionCatalog from "./InterventionCatalog";
import {Table,Notice,Panel} from "./InsightUI";
import "../pages/Korisnici.css";

export function LimitedHome(){
  const session=useActiveOrg(),entries=MODULES.filter(([key])=>mayView(session,key));
  // Samo izravno odobrene evidencije; nikad ne prikazuj nulu za neodobreni modul.
  const names=entries.map(([key])=>key).filter(key=>!["statistika","izvjestajiSjednica","podmladak","qrOprema","popisOpreme","terminal"].includes(key));
  const {data,readyBy}=useBookData(session.orgId,names);
  return <div className="perm-page"><header className="perm-header"><div><h2>Početna</h2><p>Dobro došao/la{session.fullName?", "+session.fullName:""}. Tvoje dostupne evidencije.</p></div>{mayEdit(session,"dogadaji")&&fullPage(session,"dogadaji")&&<Link className="fi-btn fi-primary" to={"/app/"+session.orgId+"/dogadaji?novi=1"}>+ Dodaj događaj/intervenciju</Link>}</header>
    <EquipmentQuickAccess/>
    <PlanningQuickAccess/>
    <BoardHighlights/>
    {!entries.length?<div className="perm-notice">Administrator još nije dodijelio pristup evidencijama. Obrati se administratoru svojeg DVD-a.</div>:<div className="perm-home-grid">{entries.map(([key,label,path])=><Link key={key} to={"/app/"+session.orgId+path}>{label}<small>{LEVELS[level(session,key)]}{readyBy[key]?" · "+(key==="posudbe"?(data[key]||[]).filter(r=>!r.razduzenoDatum).length+" aktivnih posudbi":(data[key]?.length||0)+" zapisa"):""}</small></Link>)}</div>}
  </div>;
}

const layouts={
  dogadaji:[["naziv","Događaj"],["vrstaDogadaja","Vrsta događaja"],["pocetak","Početak"],["kraj","Završetak"],["aktivnostNaziv","Aktivnost"],["lokacija","Lokacija"],["adresa","Adresa"],["voditelj","Voditelj"]],
  oprema:[["naziv","Naziv opreme"]],
  aktivnosti:[["naziv","Naziv aktivnosti"],["kategorijaId","Kategorija"]],
  vozila:[["name","Vozilo"],["tip","Tip"],["registracija","Registracija"],["status","Status"],["kilometraza","Kilometraža"]],
  zaduzenja:[["inv","Inv. broj"],["naziv","Oprema"],["clanNaziv","Član"],["voziloNaziv","Vozilo"],["datumYMD","Zaduženo"],["kolicina","Količina"],["razduzenoDatum","Razduženo"]],
  kontrolnaKnjiga:[["inv","Inv. broj"],["naziv","Oprema"],["kategorija","Kategorija"],["lokacija","Lokacija"],["unosi","Zapisi rada"]],
  inventar:[["inv","Inv. broj"],["naziv","Oprema"],["kategorija","Kategorija"],["lokacija","Lokacija"],["kolicina","Količina"],["status","Status"],["stanje","Stanje"]],
  atesti:[["naziv","Oprema"],["vrsta","Vrsta"],["serijskiBroj","Serijski broj"],["vrijediDoYMD","Vrijedi do"]],
  inventure:[["date","Datum"],["mode","Vrsta"],["revision","Revizija"],["status","Status"],["rowCount","Broj stavki"]],
};
const detailLabels={vrstaDogadaja:"Vrsta događaja",razlogUlaska:"Razlog ulaska",...Object.fromEntries(VEHICLE_SPEC_FIELDS.map(f=>[f.key,f.label])),intervencijaPodvrstaNaziv:"Podvrsta intervencije",naziv:"Naziv",opis:"Opis",napomena:"Napomena",inv:"Inventarni broj",kategorija:"Kategorija",lokacija:"Lokacija",adresa:"Adresa",podlokacija:"Podlokacija",kolicina:"Količina",jedinica:"Jedinica",status:"Status",stanje:"Stanje",clanNaziv:"Član",voziloNaziv:"Vozilo",datumYMD:"Datum",operativniKvarovi:"Kvarovi",operativniIzlasci:"Izlasci",unosi:"Zapisi rada",date:"Datum inventure",commission:"Komisija",revision:"Revizija"};
const ignored=new Set(["id","orgId","createdAt","updatedAt","createdBy","updatedBy","lockedBy","createdByUid","updatedByUid","generation","prefix","sequence","editVersion","vrstaDogadajaVersion","opisRich"]);
function display(value){
  if(value==null||value==="")return "—";
  if(typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value))return formatCalendarDate(value);
  if(typeof value==="string"&&/^\d{4}-\d{2}-\d{2}T/.test(value)){const d=new Date(value);if(!isNaN(d))return d.toLocaleString("hr-HR");}
  if(value?.toDate)return value.toDate().toLocaleString("hr-HR");
  if(Array.isArray(value))return value.length+" zapisa";
  if(typeof value==="object")return "Detalji";
  return String(value);
}
function Detail({value}){
  if(Array.isArray(value))return value.length?<div className="perm-detail-list">{value.map((item,i)=><Detail key={i} value={item}/>)}</div>:"—";
  if(value&&typeof value==="object"&&!value.toDate)return <dl className="perm-detail">{Object.entries(value).filter(([k])=>!ignored.has(k)).map(([k,v])=><div key={k}><dt>{detailLabels[k]||k.replace(/([a-z])([A-Z])/g,"$1 $2")}</dt><dd><Detail value={v}/></dd></div>)}</dl>;
  return display(value);
}
function InventoryArchive({orgId,record}){
  const [rows,setRows]=useState(null),[error,setError]=useState("");
  async function load(){
    try{
      const {loadInventoryRows}=await import("../services/inventar.js");
      const {db}=await import("../lib/firebase");
      if(typeof loadInventoryRows!=="function")throw Error("Prikaz stavki dostupan je u radnoj inventuri.");
      setRows(await loadInventoryRows(db,orgId,record));
    }catch(e){setError(e.message);}
  }
  return <>{!rows&&<button className="perm-quiet" onClick={load}>Prikaži stavke zapisnika</button>}{error&&<Notice error>{error}</Notice>}{rows&&<Detail value={rows}/>}</>;
}
export function ReadonlyModule({module,interventionsOnly=false}){
  const session=useActiveOrg(),{orgId}=session,canUnlock=useInterventionUnlock(session);
  const names=module==="aktivnosti"?["aktivnostiKategorije","aktivnosti"]:module==="zaduzenja"?["zaduzenja","skladiste"]:module==="inventar"?["inventar","inventure"]:[module];
  const {data,ready,error}=useBookData(orgId,names);
  const [search,setSearch]=useState(""),[selected,setSelected]=useState(null),[tab,setTab]=useState(module);
  const collection=names.includes(tab)?tab:module;
  const rows=(data[collection]||[]).filter(r=>r.id!=="__firetrack_book_revision"&&r.id!==INTERVENTION_CATALOG_ID&&(!interventionsOnly||eventGroup(r)==="intervention")).map(r=>({...r,...(collection==="dogadaji"?{vrstaDogadaja:eventGroupLabel(eventGroup(r))}:{}),...(collection==="clanovi"?{uloga:displayMemberRole(r.uloga)}:{}),...(collection==="vozila"?{name:vehicleLabel(r),...Object.fromEntries(VEHICLE_SPEC_FIELDS.map(f=>[f.key,vehicleSpecDisplay(r[f.key])]))}:{}),...(collection==="aktivnosti"?{kategorijaId:data.aktivnostiKategorije?.find(c=>c.id===r.kategorijaId)?.naziv||r.kategorijaId}:{})}));
  const visible=rows.filter(r=>JSON.stringify(r).toLocaleLowerCase("hr").includes(search.toLocaleLowerCase("hr")));
  const selectedRow=rows.find(r=>r.id===selected);
  const rawEvent=collection==="dogadaji"?(data.dogadaji||[]).find(r=>r.id===selected):null;
  const columns=(layouts[collection]||[["naziv","Naziv"],["inv","Inv. broj"],["kolicina","Količina"]]).map(([key,label])=>({key,label,render:r=>display(r[key])}));
  return <div className="perm-page ft-insights"><header className="perm-header"><div><h2>{interventionsOnly?"Intervencije":LABELS[module]}</h2><p>Pristup za pregled evidencije.</p></div></header>
    {module==="aktivnosti"&&<div className="ft-books ft-catalog"><InterventionCatalog orgId={orgId} catalog={interventionCatalogState(data.aktivnostiKategorije?.find(r=>r.id===INTERVENTION_CATALOG_ID))} ready={ready} canEdit={false} canDelete={false} query={search}/></div>}
    {names.length>1&&<div className="perm-presets">{names.map(n=><button type="button" className="perm-quiet" key={n} onClick={()=>{setTab(n);setSelected(null);}}>{({aktivnostiKategorije:"Kategorije",aktivnosti:"Aktivnosti",zaduzenja:"Zaduženja",skladiste:"Ručna zaliha",inventar:"Trenutno stanje",inventure:"Zapisnici inventure"})[n]}</button>)}</div>}
    <section className="perm-panel"><input aria-label="Pretraži evidenciju" type="search" placeholder="Pretraži evidenciju…" value={search} onChange={e=>setSearch(e.target.value)}/>
      {error?<Notice error>{error}</Notice>:!ready?<Notice>Učitavanje…</Notice>:<Table rows={visible} columns={[...columns,{key:"detail",label:"Pregled",render:r=><button className="perm-quiet" onClick={()=>setSelected(r.id)}>Detalji</button>}]} empty="Nema zapisa za ovaj prikaz."/>}
    </section>
    {selectedRow&&<section className="perm-panel"><div className="perm-form-head"><h3>Detalji zapisa</h3><button className="perm-quiet" onClick={()=>setSelected(null)}>Zatvori</button></div><Detail value={selectedRow}/>{rawEvent&&(eventGroup(rawEvent)==="intervention"||isInterventionLocked(rawEvent))&&<><p>{isInterventionLocked(rawEvent)?"🔒 Intervencija je zaključana.":"Intervencija nije zaključana."}</p><InterventionLockAction event={rawEvent} session={session} canLock={mayEdit(session,"dogadaji")} canUnlock={canUnlock} className="perm-quiet"/></>}{collection==="inventure"&&<InventoryArchive orgId={orgId} record={selectedRow}/>}</section>}
  </div>;
}
export function PermissionPage({module,children,interventionsOnly=false}){
  const session=useActiveOrg();
  if(session.loading)return <p>Učitavanje pristupa…</p>;
  if(!mayView(session,module))return <div className="perm-page"><div className="perm-notice perm-error"><strong>Nemaš pristup ovoj kartici.</strong><p>Za pristup se obrati administratoru DVD-a.</p></div><Link to={"/app/"+session.orgId}>Natrag na početnu</Link></div>;
  if(session.orgType==="youth"){if(["podmladak","statistika","izvjestajiSjednica"].includes(module)&&!fullPage(session,module))return <div className="perm-page"><Notice>Administrator mora dodijeliti povezane preglede.</Notice></div>;return children;}
  if(session.role==="admin")return children;
  if(["prijedlozi","zadaci","oglasnaPloca","postavkeDrustva"].includes(module))return children;
  if(NEW_MODULES.includes(module)){const missing=(DEPENDENCIES[module]||[]).filter(k=>!mayView(session,k));if(missing.length&&module!=="hidranti")return <div className="perm-page"><Notice>Za ovu evidenciju dodijeli povezane preglede: {missing.map(k=>LABELS[k]).join(", ")}.</Notice></div>;return children;}
  const dependencies=fullPage(session,module);
  if(["statistika","izvjestajiSjednica","podmladak","kilometraza","odrzavanjeVozila"].includes(module)&&!dependencies)return <div className="perm-page"><Notice>Za izračun izvještaja administrator mora dodijeliti povezane preglede: {(DEPENDENCIES[module]||[]).filter(k=>!mayView(session,k)).map(k=>LABELS[k]).join(", ")}.</Notice></div>;
  if(["podmladak","kilometraza","odrzavanjeVozila"].includes(module))return children;
  if(module==="posudbe"||module==="clanovi"||module==="statistika"||module==="atesti"||module==="izvjestajiSjednica"||(["dogadaji","oprema","aktivnosti"].includes(module)||mayEdit(session,module))&&dependencies)return <>{!mayEdit(session,module)&&<div className="perm-notice">Način pregleda – promjene su dopuštene samo prema dodijeljenim ovlastima.</div>}{children}</>;
  return <ReadonlyModule module={module} interventionsOnly={interventionsOnly}/>;
}
