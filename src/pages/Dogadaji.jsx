import InterventionLockAction from "../components/InterventionLockAction";
import useInterventionUnlock from "../hooks/useInterventionUnlock";
import {isInterventionLocked} from "./interventionLockUtils";
import FilterDisclosure from "../components/FilterDisclosure";
// src/pages/Dogadaji.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import { Link,useParams, useSearchParams } from "react-router-dom";
import EventDateTimePicker from "../components/EventDateTimePicker";
import {attendanceRange,attendanceRecords,attendanceProgress,defaultAttendance} from "./attendanceUtils";
import AttendanceEditor from "../components/AttendanceEditor";
import DescriptionEditor,{FormattedDescription} from "../components/DescriptionEditor";
import {descriptionDraft,descriptionPayload} from "./descriptionUtils";
import {saveEventAttendance,saveEventDetails,createEventWithPhotos} from "../services/attendance";
import { format, differenceInMinutes } from "date-fns";
import hr from "date-fns/locale/hr";
import "./Dogadaji.css";
import useActiveOrg from "../hooks/useActiveOrg";
import {mayEdit,mayDelete} from "./permissionsUtils";
import {removeOperationalEvent} from "../services/evidencije";
import {compareMembers} from "./clanoviUtils";
import {participationCounts,participantGroups} from "./participantUtils";
import {youthIdsForSave} from "./youthUtils";
import {formatLocalDateTime} from "./operativaUtils";
import useBookData from "../hooks/useBookData";
import {INTERVENTION_CATALOG_ID,interventionCatalogState,interventionChildren,isInterventionNodeId,regularCategories,interventionSelection,interventionPath,manualInterventionAllowed} from "./interventionCatalog";
import {db} from "../lib/firebase";
import EventReportDialog from "../components/EventReportDialog";
import {REPORT_ADDRESS_MAX} from "./eventReportUtils";
import {loadEventPhotos} from "../services/interventionPhotos";
import {PhotoEditor,PhotoGallery} from "../components/InterventionPhotos";
import {EXTINGUISHING_FIELDS,INTERVENTION_TEXT_FIELDS,interventionDetailsDraft,normalizeInterventionDetails,interventionDetailRows} from "./interventionDetails";
import {
  eventDate, eventDuration, memberIds, durationLabel,
  categoryName, categoryOptions, filterEvents, isHouseEntryCategory, HOUSE_ENTRY_CATEGORY_ID, HOUSE_ENTRY_CATEGORY_NAME, eventExtraFields, INTERVENTION_KINDS, interventionKind, interventionKindLabel, interventionBreakdown, eventSummary, activityTone, EVENT_GROUPS, categoryGroup, eventGroup, eventGroupLabel,
} from "./dogadajiUtils";


import {
  DogadajiAPI,
  OpremaAPI,
  AktivnostiAPI,
} from "../services/db";

export default function Dogadaji({ dogadaji, clanovi, vozila, interventionsOnly=false }) {
  const { orgId } = useParams();
  const session=useActiveOrg(),canEdit=mayEdit(session,"dogadaji"),canDelete=mayDelete(session,"dogadaji");
  const canUnlock=useInterventionUnlock(session);
  const [searchParams, setSearchParams] = useSearchParams();
  const vehicleFilter = searchParams.get("vozilo") || "";
  const linkedEvent = searchParams.get("dogadaj") || "";
  const groupFilter=interventionsOnly?"intervention":EVENT_GROUPS.some(([id])=>id===searchParams.get("skupina"))?searchParams.get("skupina"):"";
  const startNew = searchParams.get("novi") === "1";
  const startAttendance = searchParams.get("vrijeme") === "1";

  // UI
  const [showForm, setShowForm] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [reportEvent,setReportEvent]=useState(null);
  const [filters, setFilters] = useState({ query: "", year: "", month: "", category: "", interventionType:"", sort: "newest" });
  const [page, setPage] = useState(1);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const pageSize = 20;

  // Time editor
  const [showTimeEditor, setShowTimeEditor] = useState(false);
  const [timeEditEvent, setTimeEditEvent] = useState(null);
  const [timeEditSelectedIds, setTimeEditSelectedIds] = useState([]);

  // žive liste
  const [opremaList, setOpremaList] = useState([]);
  const {data:categoryData,ready:catalogReady,error:catalogLoadError}=useBookData(orgId,["aktivnostiKategorije"]);
  const katList=useMemo(()=>regularCategories(categoryData.aktivnostiKategorije).sort((a,b)=>String(a.naziv||"").localeCompare(String(b.naziv||""),"hr")),[categoryData.aktivnostiKategorije]);
  const interventionCatalog=interventionCatalogState(categoryData.aktivnostiKategorije.find(r=>r.id===INTERVENTION_CATALOG_ID));
  const interventionNodes=interventionCatalog.nodes;
  const [activityList, setActivityList] = useState([]);

  // forma
  const [naziv, setNaziv] = useState("");
  const [group,setGroup]=useState("activity");
  const [defaultFull,setDefaultFull]=useState(true);
  const [showOtherMembers,setShowOtherMembers]=useState(false);
  const [participantSort,setParticipantSort]=useState("activity");
  const [pocetak, setPocetak] = useState(null);
  const [kraj, setKraj] = useState(null);
  const [timePickerOpen, setTimePickerOpen] = useState("");
  const [lokacija, setLokacija] = useState("");
  const [adresa,setAdresa]=useState("");
  const [katId, setKatId] = useState("");
  const [vrstaId, setVrstaId] = useState("");
  const [subId,setSubId]=useState("");
  const [manualName,setManualName]=useState("");
  const [brojDojavnice,setBrojDojavnice]=useState(""),[intervencijaVrsta,setIntervencijaVrsta]=useState(""),[razlogUlaska,setRazlogUlaska]=useState("");
  const [details,setDetails]=useState(()=>interventionDetailsDraft());
  const [photos,setPhotos]=useState([]),[photosDirty,setPhotosDirty]=useState(false),[photoBusy,setPhotoBusy]=useState(false),[photoStatus,setPhotoStatus]=useState("ready");
  const photoRequest=useRef(0),editingSnapshot=useRef(null);
  const [voditelj, setVoditelj] = useState("");
  const [opis, setOpis] = useState("");

  const [selVozila, setSelVozila] = useState([]);
  const [selOprema, setSelOprema] = useState([]);
  const [selClanovi, setSelClanovi] = useState([]);

  const [qVoz, setQVoz] = useState("");
  const [qOpr, setQOpr] = useState("");
  const [qClan, setQClan] = useState("");

  const [editId, setEditId] = useState(null);
  const formTopRef = useRef(null);

  /* === Žive liste iz aktivnog DVD-a === */
  useEffect(() => {
    if (!orgId) return;
    let alive = true, unsub;
    OpremaAPI.subscribe(orgId, list => {
      if (!alive) return;
      setOpremaList(list.map(o => ({id:o.id,naziv:(o.naziv || "").trim()})).filter(o => o.naziv));
    }).then(stop => { if (alive) unsub=stop; else stop?.(); })
      .catch(error => console.error("Oprema:",error));
    return () => { alive=false; unsub?.(); };
  },[orgId]);

  // Katalog aktivnosti je malen. Jedna pretplata omogućava odabir vrste
  // bez kombiniranog Firestore indeksa i bez utrke pri promjeni kategorije.
  useEffect(() => {
    if (!orgId) return;
    let alive=true,unsub;
    AktivnostiAPI.subscribe(orgId,rows => {
      if (alive) setActivityList(rows);
    }).then(stop => { if(alive) unsub=stop;else stop?.(); })
      .catch(error => console.error("Vrste aktivnosti:",error));
    return () => {alive=false;unsub?.();};
  },[orgId]);
  const newIntervention=group==="intervention"&&isInterventionNodeId(katId);
  const interventionRoots=interventionChildren(interventionNodes);
  const vrsteList = newIntervention?interventionChildren(interventionNodes,katId):group==="intervention"?[]:activityList.filter(r => r.kategorijaId===katId).map(r=>({id:r.id,naziv:r.naziv||""}));
  const houseEntry=group==="houseEntry";
  const subTypes=newIntervention&&vrstaId?interventionChildren(interventionNodes,vrstaId):[];

  /* === helpers === */
  const fmt = (iso) => {
    if (!iso) return "—";
    const d = eventDate(iso);
    if (!d) return "—";
    return format(d, "dd.MM.yyyy HH:mm", { locale: hr });
  };

  const katNazivById = (id) => katList.find((k) => k.id === id)?.naziv || "";
  const vrstaNazivById = (id) => vrsteList.find((v) => v.id === id)?.naziv || "";

  const resetForm = () => {
    setNaziv("");
    setGroup("activity");setDefaultFull(true);setShowOtherMembers(false);
    setPocetak(null);
    setKraj(null);
    setTimePickerOpen("");
    setLokacija("");setAdresa("");
    setKatId("");
    setVrstaId("");
    setSubId("");setManualName("");setBrojDojavnice("");setIntervencijaVrsta("");setRazlogUlaska("");setDetails(interventionDetailsDraft());
    photoRequest.current++;editingSnapshot.current=null;setPhotos([]);setPhotosDirty(false);setPhotoStatus("ready");setPhotoBusy(false);
    setVoditelj("");
    setOpis("");
    setSelVozila([]);
    setSelOprema([]);
    setSelClanovi([]);
    setQVoz("");
    setQOpr("");
    setQClan("");
    setEditId(null);
    setFormError("");
  };
  const closeModal = () => {
    resetForm();
    setShowForm(false);
  };

  const totalMinutes = useMemo(() => {
    if (!pocetak || !kraj) return 0;
    const mins = Math.max(0, differenceInMinutes(kraj, pocetak));
    return isNaN(mins) ? 0 : mins;
  }, [pocetak, kraj]);

  // filteri
  const fltVoz = useMemo(
    () =>
      (vozila || [])
        .filter(
          (v) =>
            (v.model || "").toLowerCase().includes(qVoz.toLowerCase()) ||
            (v.registracija || "").toLowerCase().includes(qVoz.toLowerCase()) ||
            (v.tip || "").toLowerCase().includes(qVoz.toLowerCase())
        )
        .sort((a, b) => (a.model || "").localeCompare(b.model || "", "hr")),
    [vozila, qVoz]
  );

  const fltOpr = useMemo(
    () =>
      opremaList
        .slice()
        .sort((a, b) => a.naziv.localeCompare(b.naziv, "hr"))
        .filter((o) => (o.naziv || "").toLowerCase().includes(qOpr.toLowerCase())),
    [opremaList, qOpr]
  );

  const counts=useMemo(()=>participationCounts(dogadaji||[],new Date(),editId),[dogadaji,editId,showForm]);
  const groupedMembers=useMemo(()=>participantGroups(clanovi||[],{query:qClan,group,selectedIds:selClanovi,showOtherMembers,sort:participantSort,counts}),[clanovi,qClan,group,selClanovi,showOtherMembers,participantSort,counts]);

  // === toggleri (chips) ===
  const toggleSelMember = (id) => {
    setSelClanovi((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const toggleSelVozilo = (id) => {
    setSelVozila((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };
  const removeSelOprema = (id) => {
    setSelOprema((prev) => prev.filter((x) => x !== id));
  };

  // === Oprema: Enter doda postojeću ili kreira novu ===
  const onOpremaSearchKeyDown = async (e) => {
    if (e.key !== "Enter") return;
    const val = qOpr.trim();
    if (!val) return;
    try {
      const exact = opremaList.find((o) => (o.naziv || "").toLowerCase() === val.toLowerCase());
      const newId = exact ? exact.id : await OpremaAPI.createIfNotExists(orgId, val);

      setSelOprema((prev) => (prev.includes(newId) ? prev : [...prev, newId]));
      setQOpr("");
    } catch (err) {
      console.error(err);
      alert("Ne mogu dodati opremu.");
    }
  };
  const pickOpremaSuggestion = (id) => {
    setSelOprema((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setQOpr("");
  };

  /* === CRUD (ONLINE) === */
  const requiredOk = naziv.trim();
  const editingEvent = editId ? editingSnapshot.current : null;

  const saveEvent = async (editAttendance = false) => {
    if (!requiredOk || !orgId || saving || timePickerOpen || photoBusy || photoStatus!=="ready") return;
    if(editId&&isInterventionLocked((dogadaji||[]).find(d=>d.id===editId))){setFormError("Intervencija je zaključana. Zatvori obrazac.");return;}
    if (kraj && pocetak && kraj < pocetak) {
      setFormError("Kraj događaja ne može biti prije početka.");
      return;
    }
    let kategorijaNaziv = katId ? katNazivById(katId) ||
      (editingEvent?.aktivnostKategorijaId === katId ? editingEvent.aktivnostKategorijaNaziv || "" : "") : "";
    let aktivnostNaziv = vrstaId ? vrstaNazivById(vrstaId) ||
      (editingEvent?.aktivnostId === vrstaId ? editingEvent.aktivnostNaziv || editingEvent.tip || "" : "") : "";
    let subName="",manual="",normalizedDetails;
    if(group==="intervention"){
      if(!catalogReady||interventionCatalog.error){setFormError(catalogLoadError||interventionCatalog.error||"Pričekaj učitavanje kataloga intervencija.");return;}
      try{
        manual=newIntervention&&manualInterventionAllowed(katId,vrstaId)?manualName.trim():"";
        if(newIntervention)[kategorijaNaziv,aktivnostNaziv,subName]=interventionSelection(interventionNodes,[katId,vrstaId,subId],editingEvent,manual);
        else if(!(editingEvent&&eventGroup(editingEvent,katList,activityList)==="intervention"&&(editingEvent.aktivnostKategorijaId||"")===katId&&(editingEvent.aktivnostId||"")===vrstaId))throw Error("Odaberi skupinu iz novog kataloga intervencija.");
        normalizedDetails=normalizeInterventionDetails(details);
      }catch(e){setFormError(e.message);return;}
    }
    let extra;
    try{extra=eventExtraFields(group,houseEntry,{brojDojavnice,intervencijaVrsta,razlogUlaska});}catch(e){setFormError(e.message);return;}
    if(houseEntry)aktivnostNaziv=kategorijaNaziv=HOUSE_ENTRY_CATEGORY_NAME;
    if(group==="training"&&!aktivnostNaziv&&!kategorijaNaziv)aktivnostNaziv="Vježba";
    const payload = {
      ...extra,
      naziv: naziv.trim(), vrstaDogadaja:group, vrstaDogadajaVersion:2, pocetak: pocetak ? pocetak.toISOString() : "",
      kraj: kraj ? kraj.toISOString() : "", lokacija, adresa:adresa.trim(),
      aktivnostKategorijaId: houseEntry?(isHouseEntryCategory({id:katId,naziv:katNazivById(katId)})?katId:HOUSE_ENTRY_CATEGORY_ID):katId || "", aktivnostKategorijaNaziv: kategorijaNaziv,
      aktivnostId: houseEntry?"":vrstaId || "", aktivnostNaziv, voditelj, ...descriptionPayload(opis),
      ...(group==="intervention"||editingEvent?.intervencijaPodvrstaId||editingEvent?.intervencijaPodvrstaNaziv?{intervencijaPodvrstaId:newIntervention?subId:"",intervencijaPodvrstaNaziv:newIntervention?subName:""}:{}),
      ...(group==="intervention"?{intervencijaRucniNaziv:manual,intervencijaDetalji:normalizedDetails}:{}),
      clanovi: selClanovi.slice(), clanoviPodmlatka:group==="youth"?youthIdsForSave(selClanovi,clanovi||[],editingEvent):[], vozila: selVozila.slice(), oprema: selOprema.slice(),
      // Zadrži evidentirana vremena za članove koji i dalje sudjeluju.
      clanSudjelovanje: defaultAttendance(editingEvent,selClanovi,pocetak,kraj,defaultFull),
      tip: subName || aktivnostNaziv || manual || kategorijaNaziv || (editingEvent && !editingEvent.aktivnostKategorijaId && !editingEvent.aktivnostId && !katId && !vrstaId ? editingEvent.tip || "" : ""),
    };
    setSaving(true); setFormError("");
    try {
      let savedId = editId;
      if (editId) await saveEventDetails(orgId,editingEvent,payload,photosDirty?photos:undefined);
      else {
        savedId = photos.length?await createEventWithPhotos(orgId,payload,photos):await DogadajiAPI.create(orgId,payload);
        setFilters({ query: "", year: "", month: "", category: "", interventionType:"", sort: "newest" });
        setPage(1);
        if(groupFilter&&groupFilter!==group)setGroupFilter(group);
      }
      closeModal();
      if (editAttendance === true && payload.clanovi.length) {
        setTimeEditEvent({...payload,id:savedId});
        setTimeEditSelectedIds(memberIds(payload));
        setShowTimeEditor(true);
        setExpandedId(savedId);
      }
    } catch (e) {
      console.error(e);
      setFormError((e?.message?.includes("u međuvremenu")||e?.message?.includes("zaključana"))?e.message:"Spremanje u bazu nije uspjelo. Pokušaj ponovno.");
    } finally { setSaving(false); }
  };

  const uredi = (id) => {
    if(!canEdit)return;
    const d = (dogadaji || []).find((x) => x.id === id);
    if (!d||isInterventionLocked(d)) return;
    editingSnapshot.current=d;setEditId(id);
    setBrojDojavnice(d.brojDojavnice||"");setIntervencijaVrsta(interventionKind(d));setRazlogUlaska(d.razlogUlaska||(eventGroup(d,katList,activityList)==="houseEntry"?d.opis||(d.aktivnostNaziv!==HOUSE_ENTRY_CATEGORY_NAME?d.aktivnostNaziv||"":""):""));
    setManualName(d.intervencijaRucniNaziv||"");setDetails(interventionDetailsDraft(d.intervencijaDetalji));setPhotos([]);setPhotosDirty(false);
    const request=++photoRequest.current;
    setPhotoStatus(d.intervencijaFotoCount?"loading":"ready");
    if(d.intervencijaFotoCount)loadEventPhotos(db,orgId,d).then(images=>{if(photoRequest.current===request){setPhotos(images);setPhotoStatus("ready");}}).catch(()=>{if(photoRequest.current===request)setPhotoStatus("error");});
    setGroup(eventGroup(d,katList,activityList));setDefaultFull(true);setShowOtherMembers(false);

    setNaziv(d.naziv || "");
    setPocetak(eventDate(d.pocetak));
    setKraj(eventDate(d.kraj));
    setTimePickerOpen("");
    setLokacija(d.lokacija || "");setAdresa(d.adresa||"");
    setKatId(d.aktivnostKategorijaId || "");
    setVrstaId(d.aktivnostId || "");
    setSubId(d.intervencijaPodvrstaId||"");
    setVoditelj(d.voditelj || "");
    setOpis(descriptionDraft(d));
    setSelVozila(d.vozila || []);
    setSelOprema(d.oprema || []);

    setSelClanovi(memberIds(d));
    setFormError("");
    setShowForm(true);
    formTopRef.current?.scrollTo?.(0, 0);
  };

  const obrisi = async (id) => {
    if (!orgId||!canDelete||isInterventionLocked((dogadaji||[]).find(d=>d.id===id))) return;
    if (!window.confirm("Sigurno obrisati događaj?")) return;

    try {
      await removeOperationalEvent(orgId,id);
      if (expandedId === id) setExpandedId(null);
    } catch (e) {
      console.error(e);
      alert(e?.message||"Brisanje nije uspjelo.");
    }
  };

  // ESC zatvara modal
  useEffect(() => {
    if (!showForm || saving || photoBusy) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (timePickerOpen) { setTimePickerOpen(""); return; }
        closeModal();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showForm, saving, timePickerOpen,photoBusy]);

  const allEvents = useMemo(() => Array.isArray(dogadaji) ? dogadaji : [], [dogadaji]);
  const filterLookups = useMemo(() => ({
    members: new Map((clanovi || []).map(c => [c.id, [c.ime,c.prezime,c.uloga].filter(Boolean).join(" ")])),
    vehicles: new Map((vozila || []).map(v => [v.id, [v.tip,v.model,v.registracija].filter(Boolean).join(" ")])),
    equipment: new Map(opremaList.map(o => [o.id,o.naziv])),
    categories: katList, activities:activityList,
  }), [clanovi,vozila,opremaList,katList,activityList]);
  const filtered = useMemo(() => filterEvents(allEvents, {...filters,vehicleId:vehicleFilter,group:interventionsOnly?"intervention":linkedEvent?"":groupFilter}, filterLookups).filter(e=>!linkedEvent||e.id===linkedEvent),[allEvents,filters,filterLookups,vehicleFilter,linkedEvent,groupFilter,interventionsOnly]);
  const interventionCounts=interventionBreakdown(filtered,katList,activityList);
  const summary = useMemo(() => eventSummary(filtered),[filtered]);
  const years = useMemo(() => [...new Set(allEvents.map(e => eventDate(e.pocetak)?.getFullYear()).filter(Boolean))]
    .sort((a,b) => b-a),[allEvents]);
  const categories = useMemo(() => categoryOptions(allEvents,katList),[allEvents,katList]);
  const totalPages = Math.max(1,Math.ceil(filtered.length/pageSize));
  const currentPage = Math.min(page,totalPages);
  const visible = filtered.slice((currentPage-1)*pageSize,currentPage*pageSize);
  const groupCount=key=>allEvents.filter(e=>eventGroup(e,katList,activityList)===key).length;
  const setGroupFilter=value=>{if(interventionsOnly)return;const next=new URLSearchParams(searchParams);if(value)next.set("skupina",value);else next.delete("skupina");next.delete("dogadaj");next.delete("vrijeme");setSearchParams(next,{replace:true});setPage(1);setExpandedId(null);};
  const hasFilters = !!((!interventionsOnly&&groupFilter) || filters.query || filters.year || filters.month || filters.category || filters.interventionType || vehicleFilter || linkedEvent);
  const setVehicleFilter = value => {
    const next = new URLSearchParams(searchParams);
    if(value)next.set("vozilo",value);else next.delete("vozilo");
    setSearchParams(next,{replace:true});
    setPage(1); setExpandedId(null);
  };
  const updateFilter = (key,value) => {
    setFilters(prev => ({...prev,[key]:value}));
    setPage(1); setExpandedId(null);
  };
  const clearFilters = () => {
    setFilters({query:"",year:"",month:"",category:"",interventionType:"",sort:"newest"});
    const next=new URLSearchParams(searchParams);next.delete("vozilo");next.delete("dogadaj");next.delete("vrijeme");next.delete("skupina");setSearchParams(next,{replace:true});
    setPage(1); setExpandedId(null);
  };
  const newEvent = (type) => { if(!canEdit)return;resetForm();const next=interventionsOnly?"intervention":EVENT_GROUPS.some(([id])=>id===type)?type:groupFilter||"activity";setGroup(next);if(next==="houseEntry"){setNaziv(HOUSE_ENTRY_CATEGORY_NAME);setLokacija("Vatrogasni dom");}setShowForm(true); };
  const changeGroup=type=>{if(type===group||interventionsOnly)return;setGroup(type);if(type==="houseEntry"){setNaziv(prev=>prev.trim()?prev:HOUSE_ENTRY_CATEGORY_NAME);setLokacija(prev=>prev.trim()?prev:"Vatrogasni dom");}else setNaziv(prev=>prev===HOUSE_ENTRY_CATEGORY_NAME?"":prev);setKatId("");setVrstaId("");setSubId("");setManualName("");setRazlogUlaska("");setShowOtherMembers(false);};
  useEffect(()=>{
    if(linkedEvent){setExpandedId(linkedEvent);setPage(1);}
  },[linkedEvent]);
  useEffect(()=>{
    if(!startNew||!canEdit)return;
    newEvent(searchParams.get("novaVrsta")||groupFilter);
    const next=new URLSearchParams(searchParams);next.delete("novi");next.delete("novaVrsta");next.delete("dogadaj");next.delete("vrijeme");next.delete("vozilo");setSearchParams(next,{replace:true});
  },[startNew]);

  /* === TIME EDITOR === */
  const openTimeEditor = (eventId) => {
    if(!canEdit)return;
    const ev = allEvents.find(e => e.id === eventId);
    if (!ev||isInterventionLocked(ev)) return;
    setTimeEditEvent(ev);
    setTimeEditSelectedIds(memberIds(ev));
    setShowTimeEditor(true);
  };
  useEffect(()=>{
    if(!canEdit||!startAttendance||!linkedEvent||showForm||showTimeEditor||!allEvents.some(e=>e.id===linkedEvent))return;
    openTimeEditor(linkedEvent);
    const next=new URLSearchParams(searchParams);next.delete("vrijeme");setSearchParams(next,{replace:true});
  },[startAttendance,linkedEvent,allEvents,showForm,showTimeEditor]);
  const closeTimeEditor = () => {
    setShowTimeEditor(false);
    setTimeEditEvent(null);
    setTimeEditSelectedIds([]);
  };

  const generatePdf = evt => setReportEvent(evt);

  return (
    <div className="ft-events">
      {reportEvent&&<EventReportDialog key={reportEvent.id} event={reportEvent} group={eventGroup(reportEvent,katList,activityList)} session={session} clanovi={clanovi} vozila={vozila} oprema={opremaList} close={()=>setReportEvent(null)}/>} 
      <header className="ev-page-header">
        <div><h2>{interventionsOnly?"Intervencije":"Događaji"}</h2><p>{interventionsOnly?"Evidencija intervencija, sudionika i angažirane opreme":"Evidencija aktivnosti, sudionika i angažirane opreme"}</p></div>
        <div className="ev-header-actions"><button type="button" className="ev-primary" disabled={!canEdit} onClick={()=>newEvent()}>{interventionsOnly?"+ Dodaj intervenciju":"+ Dodaj događaj/intervenciju"}</button></div>
      </header>

      <section className="ev-stats" aria-label="Sažetak prikazanih događaja">
        <div className="ev-stat"><span className="ev-stat-label">Događaji</span><strong>{summary.events}</strong><span className="ev-stat-hint">{hasFilters ? "U odabranom prikazu" : "Ukupno u evidenciji"}</span></div>
        <div className="ev-stat ev-intervention-stat"><span className="ev-stat-label">Intervencije</span><strong>{filtered.filter(e=>eventGroup(e,katList,activityList)==="intervention").length}</strong><span className="ev-stat-hint">{interventionCounts.real} pravih · {interventionCounts.internal} internih{interventionCounts.unmarked?" · "+interventionCounts.unmarked+" neoznačeno":""}</span></div>
        <div className="ev-stat"><span className="ev-stat-label">Sudjelovanja članova</span><strong>{summary.members}</strong><span className="ev-stat-hint">Ukupan broj sudjelovanja</span></div>
        <div className="ev-stat"><span className="ev-stat-label">Trajanje događaja</span><strong className="ev-stat-duration">{durationLabel(summary.minutes)}</strong><span className="ev-stat-hint">Događaji s početkom i krajem</span></div>
        <div className="ev-stat ev-stat-accent"><span className="ev-stat-label">Sati članova</span><strong className="ev-stat-duration">{durationLabel(summary.memberMinutes)}</strong><span className="ev-stat-hint">Evidentirano vrijeme članova</span></div>
      </section>

      <section className="ev-panel" aria-label="Popis događaja">
        <div className="ev-panel-header"><h3>{interventionsOnly?"Popis intervencija":"Popis događaja"}</h3><span>{filtered.length} {hasFilters ? "od " + allEvents.length : ""} zapisa</span></div>
{!interventionsOnly&&<div className="ev-group-tabs" role="group" aria-label="Vrste događaja">{[["","Svi događaji"],...EVENT_GROUPS.map(([key,label])=>[key,key==="intervention"?"Intervencije":key==="activity"?"Ostale aktivnosti":key==="training"?"Vježbe":label])].map(([key,label])=><button type="button" key={key} className={"ev-quiet"+(groupFilter===key?" ev-group-active":"")} aria-pressed={groupFilter===key} onClick={()=>setGroupFilter(key)}>{label}{key&&<small>{groupCount(key)}</small>}</button>)}</div>}
        <FilterDisclosure active={[filters.query,filters.year,filters.month,filters.category,filters.interventionType,filters.sort!=="newest",vehicleFilter,linkedEvent,!interventionsOnly&&groupFilter].filter(Boolean).length} onClear={clearFilters}>
        <div className="ev-filters">
          <label className="ev-search"><span>Pretraga</span><input type="search" value={filters.query} onChange={e => updateFilter("query",e.target.value)} placeholder="Naziv, član, lokacija, vozilo…" /></label>
          <label><span>Godina</span><select value={filters.year} onChange={e => updateFilter("year",e.target.value)}><option value="">Sve godine</option>{years.map(y => <option key={y} value={String(y)}>{y}.</option>)}</select></label>
          <label><span>Mjesec</span><select value={filters.month} onChange={e => updateFilter("month",e.target.value)}><option value="">Svi mjeseci</option>{Array.from({length:12},(_,i) => <option key={i} value={String(i+1)}>{new Intl.DateTimeFormat("hr-HR",{month:"long"}).format(new Date(2026,i,1))}</option>)}</select></label>
          <label><span>Kategorija</span><select value={filters.category} onChange={e => updateFilter("category",e.target.value)}><option value="">Sve kategorije</option>{categories.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}</select></label>
          <label><span>Oznaka intervencije</span><select value={filters.interventionType} onChange={e=>updateFilter("interventionType",e.target.value)}><option value="">Sve oznake</option>{INTERVENTION_KINDS.map(([id,label])=><option key={id} value={id}>{label}</option>)}<option value="unmarked">Nije označeno</option></select></label>
          <label><span>Vozilo</span><select value={vehicleFilter} onChange={e=>setVehicleFilter(e.target.value)}><option value="">Sva vozila</option>{vehicleFilter && !(vozila || []).some(v=>v.id===vehicleFilter)&&<option value={vehicleFilter}>Vozilo iz poveznice</option>}{(vozila || []).map(v=><option key={v.id} value={v.id}>{[v.model,v.registracija].filter(Boolean).join(" · ") || v.tip || "Vozilo"}</option>)}</select></label>
          <label><span>Sortiranje</span><select value={filters.sort} onChange={e => updateFilter("sort",e.target.value)}><option value="newest">Najnoviji prvo</option><option value="oldest">Najstariji prvo</option><option value="name">Naziv A–Ž</option></select></label>
        </div>
</FilterDisclosure>

        {visible.length > 0 ? <>
          <div className="ev-list-head ev-row-grid" aria-hidden="true"><span>Događaj</span><span>Aktivnost</span><span>Datum / vrijeme</span><span>Lokacija</span><span>Članovi</span><span>Akcije</span></div>
          <div className="ev-list">
            {visible.map(d => (
              <EventRow key={d.id} d={d} fmt={fmt} expandedId={expandedId} setExpandedId={setExpandedId}
                session={session} canUnlock={canUnlock} canEdit={canEdit&&!isInterventionLocked(d)} canDelete={canDelete&&!isInterventionLocked(d)} uredi={uredi} obrisi={obrisi} openTimeEditor={openTimeEditor} onPrintPDF={generatePdf}
                clanovi={clanovi} vozila={vozila} oprema={opremaList} categories={katList} activities={activityList}/>
            ))}
          </div>
          <div className="ev-pagination">
            <span>Prikaz {(currentPage-1)*pageSize+1}–{Math.min(currentPage*pageSize,filtered.length)} od {filtered.length}</span>
            <div className="ev-pagination-controls">
              <button type="button" className="ev-quiet" disabled={currentPage<=1} onClick={() => {setPage(currentPage-1);setExpandedId(null);}}>‹ Prethodna</button>
              <span>{currentPage} / {totalPages}</span>
              <button type="button" className="ev-quiet" disabled={currentPage>=totalPages} onClick={() => {setPage(currentPage+1);setExpandedId(null);}}>Sljedeća ›</button>
            </div>
          </div>
        </> : <div className="ev-empty">
          <div className="ev-empty-symbol" aria-hidden="true">▤</div>
          <h4>{hasFilters ? "Nema odgovarajućih događaja" : "Još nema događaja"}</h4>
          <p>{hasFilters ? "Promijeni kriterije pretrage ili ukloni filtre." : "Dodaj prvi događaj i započni voditi evidenciju aktivnosti društva."}</p>
          <button type="button" className={hasFilters ? "ev-quiet" : "ev-primary"} disabled={!hasFilters&&!canEdit} onClick={hasFilters ? clearFilters : newEvent}>{hasFilters ? "Očisti filtre" : interventionsOnly?"+ Dodaj intervenciju":"+ Dodaj događaj/intervenciju"}</button>
        </div>}
      </section>

      {/* MODAL: unos/uredi */}
      {showForm && (
        <div className="modal-overlay ev-overlay" onClick={() => { if (!saving&&!photoBusy) closeModal(); }}>
          <div
            className="modal ev-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="ev-form-title"
            ref={formTopRef}
          >
            <div className="modal-header ev-modal-header">
              <div><h3 id="ev-form-title">{editId ? "Uredi događaj" : "Novi događaj"}</h3><p>Osnovni podaci, sudionici i resursi</p></div>
              {pocetak && kraj && <span className="ev-duration-pill">{durationLabel(totalMinutes)}</span>}
              <button type="button" className="ev-icon-button" aria-label="Zatvori" disabled={saving||photoBusy} onClick={closeModal}>×</button>
            </div>

            <div className="modal-body modal-scroll ev-modal-body">
              {/* Osnovno */}
              <section className="card ev-form-card">
                <div className="card-title">Osnovni podaci</div>
                <div className="grid-2">
                  <div className="form-col">
                    <label htmlFor="ev-name">Naziv događaja *</label>
                    <input id="ev-name" autoFocus required placeholder="Naziv intervencije, vježba" type="text" value={naziv} onChange={(e) => setNaziv(e.target.value)} />
                  </div>
                  <div className="form-col">
                    <label htmlFor="ev-location">Lokacija</label>
                    <input id="ev-location" placeholder="Mjesto događaja" type="text" value={lokacija} onChange={(e) => setLokacija(e.target.value)} />
                    <button className="ev-quiet ev-location-shortcut" type="button" onClick={()=>setLokacija("Vatrogasni dom")}>⌂ Vatrogasni dom</button>
                  </div>
                  <div className="form-col">
                    <label htmlFor="ev-address">Adresa događaja</label>
                    <input id="ev-address" placeholder="Ulica, kućni broj, mjesto" type="text" maxLength={REPORT_ADDRESS_MAX} value={adresa} onChange={e=>setAdresa(e.target.value)}/>
                  </div>
                  <EventDateTimePicker id="ev-start" label={houseEntry?"Dolazak":"Početak"} value={pocetak} onChange={setPocetak}
                    open={timePickerOpen === "start"} onOpen={() => setTimePickerOpen("start")} onClose={() => setTimePickerOpen("")}
                    blocked={timePickerOpen === "end"} disabled={saving} />
                  <EventDateTimePicker id="ev-end" label={houseEntry?"Odlazak (opcija)":"Kraj (opcija)"} value={kraj} durationFrom={pocetak} onChange={setKraj} fallback={pocetak} minDate={pocetak}
                    open={timePickerOpen === "end"} onOpen={() => setTimePickerOpen("end")} onClose={() => setTimePickerOpen("")}
                    blocked={timePickerOpen === "start"} disabled={saving} />
                </div>
              </section>

              {/* Aktivnost */}
              <section className="card ev-form-card">
                <div className="card-title">Vrsta događaja</div>
                <div className="ev-group-tabs ev-form-groups" role="group" aria-label="Vrsta događaja">{EVENT_GROUPS.filter(([key])=>!interventionsOnly||key==="intervention").map(([key,label])=><button type="button" key={key} className={"ev-quiet"+(group===key?" ev-group-active":"")} aria-pressed={group===key} onClick={()=>changeGroup(key)}>{label}</button>)}</div>
                {group==="intervention"&&(!catalogReady||interventionCatalog.error)&&<p className="ev-group-note" role="status">{catalogLoadError||interventionCatalog.error||"Učitavanje kataloga intervencija…"}</p>}
                <div className="grid-2">
                  {!houseEntry&&<div className="form-col">
                    <label htmlFor="ev-category">{group==="intervention"?"Skupina intervencije":"Kategorija aktivnosti"}</label>
                    <select id="ev-category" value={katId} disabled={group==="intervention"&&(!catalogReady||!!interventionCatalog.error)} onChange={(e) => { setKatId(e.target.value); setVrstaId("");setSubId("");setManualName(""); }}>
                      <option value="">— Odaberi {group==="intervention"?"skupinu":"kategoriju"} —</option>
                      {katId && !interventionRoots.some(k=>k.id===katId) && (group==="intervention"||!katList.some(k=>k.id===katId)) && <option value={katId}>Prethodno evidentirano: {editingEvent?.aktivnostKategorijaNaziv || "Prethodna kategorija"}</option>}
                      {group==="intervention"&&interventionRoots.map(k=><option key={k.id} value={k.id}>{k.naziv}</option>)}
                      {group!=="intervention"&&katList.filter(k=>categoryGroup(k)===group||k.id===katId).map(k=><option key={k.id} value={k.id}>{k.naziv}</option>)}
                    </select>
                  </div>}
                  {houseEntry?<div className="form-col"><label htmlFor="ev-entry-reason">Razlog ulaska *</label><textarea id="ev-entry-reason" maxLength={1000} value={razlogUlaska} onChange={e=>setRazlogUlaska(e.target.value)} placeholder="Upiši razlog ulaska u vatrogasni dom"/></div>:<div className="form-col">
                    <label htmlFor="ev-type">{group==="intervention"?"Vrsta intervencije":"Vrsta"}</label>
                    <select id="ev-type" value={vrstaId} onChange={(e) => {setVrstaId(e.target.value);setSubId("");setManualName("");}} disabled={!katId||group==="intervention"&&!newIntervention||newIntervention&&!vrsteList.length&&!vrstaId&&katId!=="int_ostale"}>
                      <option value="">{katId==="int_ostale"?"Ručni unos naziva":katId?(newIntervention&&!vrsteList.length?"Nema dodatnih vrsta":"— Odaberi vrstu —"):group==="intervention"?"Prvo odaberi skupinu":"Prvo odaberi kategoriju"}</option>
                      {vrstaId && !vrsteList.some(v => v.id===vrstaId) && <option value={vrstaId}>{editingEvent?.aktivnostNaziv || "Prethodna vrsta"}</option>}
                      {vrsteList.map((v) => <option key={v.id} value={v.id}>{v.naziv}</option>)}
                    </select>
                  </div>}
                  {newIntervention&&(subTypes.length>0||subId)&&<div className="form-col">
                    <label htmlFor="ev-subtype">Podvrsta intervencije</label>
                    <select id="ev-subtype" value={subId} onChange={e=>setSubId(e.target.value)}>
                      <option value="">— Odaberi podvrstu —</option>
                      {subId&&!subTypes.some(v=>v.id===subId)&&<option value={subId}>{editingEvent?.intervencijaPodvrstaNaziv||"Prethodna podvrsta"}</option>}
                      {subTypes.map(v=><option key={v.id} value={v.id}>{v.naziv}</option>)}
                    </select>
                  </div>}
                  {newIntervention&&manualInterventionAllowed(katId,vrstaId)&&<div className="form-col"><label htmlFor="ev-manual-type">Dodatni naziv / podvrsta {katId==="int_ostale"&&!vrstaId?"*":""}</label><input id="ev-manual-type" maxLength={200} value={manualName} placeholder="Upiši naziv intervencije" onChange={e=>setManualName(e.target.value)}/></div>}
                </div>
                {group==="intervention"&&<div className="grid-2 ev-intervention-meta">
                  <div className="form-col"><label htmlFor="ev-dispatch-number">Broj dojavnice (neobavezno)</label><input id="ev-dispatch-number" value={brojDojavnice} maxLength={100} onChange={e=>setBrojDojavnice(e.target.value)} placeholder="Npr. 2026/001"/></div>
                  <div className="form-col"><label htmlFor="ev-intervention-kind">Oznaka intervencije</label><select id="ev-intervention-kind" value={intervencijaVrsta} onChange={e=>setIntervencijaVrsta(e.target.value)}><option value="">Nije označeno</option>{INTERVENTION_KINDS.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></div>
                </div>}
                <div className="grid-2">
                  <div className="form-col">
                    <label htmlFor="ev-lead">Voditelj događaja</label>
                    <input id="ev-lead" type="text" value={voditelj} onChange={(e) => setVoditelj(e.target.value)} />
                  </div>
                  <div className="form-col">
                    <label htmlFor="ev-description">Opis</label>
                    <DescriptionEditor value={opis} onChange={setOpis}/>
                  </div>
                </div>
              </section>

              {/* Članovi — CHIPS */}
              <section className="card ev-form-card">
                <div className="card-title ev-selection-title"><span>Sudionici</span><span>{selClanovi.length} odabrano</span></div>

                <div className="form-col">
                  <input
                    className="picker-search"
                    placeholder="Pretraži članove…" aria-label="Pretraži sudionike"
                    value={qClan}
                    onChange={(e) => setQClan(e.target.value)}
                  />
                </div>

                <div className="ev-member-options">{group!=="intervention"&&<label><input type="checkbox" checked={showOtherMembers} onChange={e=>setShowOtherMembers(e.target.checked)}/> {group==="youth"?"Prikaži i odrasle članove / voditelje":"Prikaži i podmladak / mladež"}</label>}
                  <label><input type="checkbox" checked={defaultFull} onChange={e=>setDefaultFull(e.target.checked)}/> Novo odabranim članovima upiši puno trajanje</label><small>Trajanje se automatski upisuje kad su početak i kraj poznati. Pojedinačna vremena možeš naknadno urediti.</small></div>
                <div className="ev-participant-sort"><label htmlFor="ev-participant-sort">Sortiraj sudionike</label><select id="ev-participant-sort" value={participantSort} onChange={e=>setParticipantSort(e.target.value)}><option value="activity">Najaktivniji (broj sudjelovanja)</option><option value="name">Abecedno po imenu (A–Ž)</option></select><span>{selClanovi.length} odabrano</span></div>
                <div className="ev-participant-groups">
                  {groupedMembers.map(({id,label,members})=><section className="ev-participant-group" key={id}><h4>{label} <small>{members.length}</small></h4><div className="chips-grid">
                    {members.map(c=><button key={c.id} type="button" className={`chip ${selClanovi.includes(c.id)?"is-selected":""}`} aria-pressed={selClanovi.includes(c.id)} onClick={()=>toggleSelMember(c.id)}>{c.ime} {c.prezime}</button>)}
                  </div></section>)}
                  {!groupedMembers.length&&<div className="picker-empty">Nema rezultata.</div>}
                </div>

                <div style={{ marginTop: 6, fontSize: 12, color: "var(--ft-muted,#666)" }}>
                  Detaljna vremena svakog člana uredi nakon spremanja kroz <b>“Vrijeme članova”</b>.
                </div>
              </section>

              {/* Vozila — CHIPS */}
              <section className="card ev-form-card">
                <div className="card-title ev-selection-title"><span>Vozila</span><span>{selVozila.length} odabrano</span></div>
                <div className="form-col">
                  <input
                    className="picker-search"
                    placeholder="Pretraži vozila…" aria-label="Pretraži vozila"
                    value={qVoz}
                    onChange={(e) => setQVoz(e.target.value)}
                  />
                </div>

                <div className="chips-grid">
                  {fltVoz.map((v) => {
                    const selected = selVozila.includes(v.id);
                    const label = `${v.model}${v.registracija ? ` (${v.registracija})` : ""}`;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        className={`chip ${selected ? "is-selected" : ""}`}
                        onClick={() => toggleSelVozilo(v.id)}
                        aria-pressed={selected}
                        title={label}
                      >
                        {label}
                      </button>
                    );
                  })}
                  {fltVoz.length === 0 && (
                    <div className="picker-empty" style={{ width: "100%" }}>
                      Nema rezultata.
                    </div>
                  )}
                </div>
              </section>

              {/* Oprema */}
              <section className="card ev-form-card" style={{ position: "relative" }}>
                <div className="card-title ev-selection-title"><span>Oprema</span><span>{selOprema.length} odabrano</span></div>

                {selOprema.length > 0 && (
                  <div className="chips-grid" style={{ marginBottom: 8 }}>
                    {selOprema.map((id) => {
                      const o = opremaList.find((x) => x.id === id);
                      return (
                        <button
                          key={id}
                          type="button"
                          className="chip is-selected"
                          onClick={() => removeSelOprema(id)}
                          title="Ukloni"
                        >
                          {o ? o.naziv : id} &nbsp;×
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="form-col">
                  <input
                    className="picker-search"
                    placeholder="Upiši naziv opreme i Enter…" aria-label="Pretraži ili dodaj opremu"
                    value={qOpr}
                    onChange={(e) => setQOpr(e.target.value)}
                    onKeyDown={onOpremaSearchKeyDown}
                  />
                </div>

                {qOpr.trim() && (
                  <div className="picker-list" style={{ maxHeight: 220 }}>
                    {fltOpr.slice(0, 12).map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        className="picker-item"
                        onClick={() => pickOpremaSuggestion(o.id)}
                        title={o.naziv}
                        style={{ textAlign: "left" }}
                      >
                        {o.naziv}
                      </button>
                    ))}
                    {fltOpr.length === 0 && (
                      <div className="picker-empty">
                        Nema rezultata. Pritisni <b>Enter</b> za dodati “{qOpr.trim()}”.
                      </div>
                    )}
                  </div>
                )}
              </section>
              {group==="intervention"&&<section className="card ev-form-card">
                <div className="card-title">Utrošena sredstva za gašenje</div>
                <div className="ev-extinguishing-grid">{EXTINGUISHING_FIELDS.map(([key,label,unit])=><div key={key} className="form-col"><label htmlFor={"ev-"+key}>{label} ({unit})</label><input id={"ev-"+key} inputMode="decimal" value={details[key]} placeholder="Nije evidentirano" onChange={e=>setDetails(d=>({...d,[key]:e.target.value}))}/></div>)}</div>
                <p className="ev-muted">Upiši stvarno utrošenu količinu. Prazno = nije evidentirano; 0 = ništa utrošeno.</p>
                <div className="form-col"><label htmlFor="ev-other-agents">Ostala sredstva za gašenje</label><textarea id="ev-other-agents" maxLength={3000} value={details.ostalaSredstva} onChange={e=>setDetails(d=>({...d,ostalaSredstva:e.target.value}))}/></div>
              </section>}
              {group==="intervention"&&<section className="card ev-form-card"><div className="card-title">Druge postrojbe i žurne službe</div><div className="grid-2">{INTERVENTION_TEXT_FIELDS.slice(1).map(([key,label])=><div key={key} className="form-col"><label htmlFor={"ev-"+key}>{label}</label><textarea id={"ev-"+key} maxLength={3000} value={details[key]} placeholder={key==="drugePostrojbe"?"Npr. DVD, JVP, broj ljudi / vozila ili Nema":"Npr. policija, hitna pomoć ili Nema"} onChange={e=>setDetails(d=>({...d,[key]:e.target.value}))}/></div>)}</div></section>}
              {(group==="intervention"||photos.length>0||photoStatus!=="ready")&&<section className="card ev-form-card"><div className="card-title">Fotografije</div>{photoStatus==="ready"?<PhotoEditor images={photos} onChange={next=>{setPhotos(next);setPhotosDirty(true);}} busy={photoBusy} onBusy={setPhotoBusy} disabled={saving}/>:<p role="status">{photoStatus==="loading"?"Učitavanje fotografija…":"Fotografije nisu dostupne. Zatvori i ponovno otvori događaj prije uređivanja."}</p>}</section>}
            </div>

            {timePickerOpen && <p className="etp-save-hint" role="status">Potvrdi ili odustani od odabira vremena prije spremanja.</p>}
            {formError && <p className="ev-form-error" role="alert">{formError}</p>}
            <div className="modal-footer ev-modal-footer">
              <button type="button" className="ev-quiet" onClick={closeModal} disabled={saving||photoBusy}>Odustani</button>
              {selClanovi.length>0&&<button type="button" className="ev-quiet ev-save-attendance" disabled={!requiredOk||saving||!!timePickerOpen||photoBusy||photoStatus!=="ready"} onClick={()=>saveEvent(true)}>Spremi i unesi vremena</button>}
              <button type="button" className="ev-primary" onClick={() => saveEvent(false)} disabled={!requiredOk || saving || !!timePickerOpen||photoBusy||photoStatus!=="ready"}>{saving ? "Spremanje…" : editId ? "Spremi izmjene" : "Spremi događaj"}</button>
            </div>
          </div>
        </div>
      )}

      {/* TIME EDITOR */}
      {showTimeEditor && (
        <AttendanceEditor
          event={timeEditEvent}
          selectedIds={timeEditSelectedIds}
          onClose={closeTimeEditor}
          onSave={async (drafts) => {
            await saveEventAttendance(orgId,timeEditEvent,drafts);
            closeTimeEditor();
          }}
          clanovi={clanovi}
        />
      )}
    </div>
  );
}

function EventRow({
  d, fmt, expandedId, setExpandedId, uredi, obrisi, openTimeEditor, onPrintPDF,
  clanovi, vozila, oprema, categories, activities, canEdit, canDelete, session, canUnlock
}) {
  const {orgId}=useParams();
  const connectedTrips=(vozila||[]).flatMap(v=>(Array.isArray(v.operativniIzlasci)?v.operativniIzlasci:[]).filter(t=>t.eventId===d.id).map(t=>({v,t})));
  const expanded = expandedId === d.id;
  const activity = d.aktivnostNaziv || d.tip || eventGroupLabel(eventGroup(d,categories,activities));
  const group=eventGroup(d,categories,activities),locked=isInterventionLocked(d);
  const category = categoryName(d,categories);
  const start = eventDate(d.pocetak);
  const duration = eventDuration(d);
  const memberLookup=new Map((clanovi||[]).map(c=>[c.id,c]));
  const members = memberIds(d).sort((a,b)=>compareMembers(memberLookup.get(a)||{},memberLookup.get(b)||{}));
  const timeMap = attendanceRecords(d);
  const progress = attendanceProgress(d);
  const clanName = id => {
    const c = (clanovi || []).find(x => x.id === id);
    return c ? [c.ime,c.prezime].filter(Boolean).join(" ") : "Član nije u evidenciji";
  };
  const vehicleNames = (Array.isArray(d.vozila) ? d.vozila : []).map(id => {
    const v = (vozila || []).find(x => x.id === id);
    return v ? [v.model,v.registracija].filter(Boolean).join(" · ") : "Vozilo nije u evidenciji";
  });
  const equipmentNames = (Array.isArray(d.oprema) ? d.oprema : []).map(id => (oprema || []).find(o => o.id === id)?.naziv || "Oprema nije u evidenciji");
  const toggle = () => setExpandedId(expanded ? null : d.id);
  return (
    <article className={"ev-event" + (expanded ? " ev-expanded" : "")}>
      <div className="ev-row-grid ev-row">
        <div className="ev-event-name"><button type="button" className="ev-title-button" onClick={toggle} aria-expanded={expanded}>{d.naziv || "Događaj bez naziva"}</button>{d.voditelj && <small>{d.voditelj}</small>}{locked&&<span className="ev-lock-badge">🔒 Zaključano</span>}</div>
        <div className="ev-activity"><span className={"ev-activity-badge ev-tone-"+(group==="intervention"?"red":group==="youth"?"green":activityTone(d))}>{group==="intervention"?(interventionKind(d)?interventionKindLabel(d):"Intervencija"):group==="youth"||group==="training"||group==="houseEntry"?eventGroupLabel(group):activity}</span>{(["intervention","youth","training","houseEntry"].includes(group))&&activity!==eventGroupLabel(group)&&<small>{activity}</small>}{d.intervencijaPodvrstaNaziv&&group==="intervention"&&<small>{d.intervencijaPodvrstaNaziv}</small>}{d.intervencijaRucniNaziv&&group==="intervention"&&d.intervencijaRucniNaziv!==activity&&<small>{d.intervencijaRucniNaziv}</small>}{category !== activity && category!=="Bez kategorije"&&category!==eventGroupLabel(group)&&<small>{category}</small>}</div>
        <div className="ev-date">{start ? <><strong>{format(start,"dd.MM.yyyy.")}</strong><small>{format(start,"HH:mm")}{d.kraj ? " · " + durationLabel(duration) : ""}</small></> : <span className="ev-muted">Bez datuma</span>}</div>
        <div className="ev-location"><span className="ev-mobile-label">Lokacija</span><span>{d.lokacija || "—"}</span>{d.adresa&&<small>{d.adresa}</small>}</div>
        <div className="ev-participants"><span className="ev-mobile-label">Članovi</span><strong>{members.length}</strong>{members.length>0&&<small className={progress.missing?"ev-attention-text":""}>{progress.recorded}/{progress.total} s vremenom</small>}</div>
        <div className="ev-row-actions">
          <button type="button" className="ev-quiet ev-detail-toggle" aria-expanded={expanded} onClick={toggle}>{expanded ? "Sakrij ↑" : "Detalji ↓"}</button>
          {!locked&&<button type="button" className="ev-quiet" disabled={!canEdit} onClick={() => uredi(d.id)}>Uredi</button>}
          {canEdit&&members.length>0&&<button type="button" className={"ev-quiet ev-attendance-link"+(progress.missing?" ev-attendance-pending":"")} onClick={()=>openTimeEditor(d.id)}>Vrijeme članova</button>}
        </div>
      </div>
      {expanded && <div className="ev-details">
        <div className="ev-details-grid">
          <section className="ev-detail-card"><h4>Lokacija i adresa</h4><dl><div><dt>Lokacija</dt><dd>{d.lokacija||"—"}</dd></div><div><dt>Adresa</dt><dd>{d.adresa||"—"}</dd></div></dl></section>
          {group==="intervention"&&interventionPath(d)&&<section className="ev-detail-card"><h4>Vrsta intervencije</h4><p>{interventionPath(d)}</p></section>}
          <section className="ev-detail-card ev-detail-description"><h4>Opis događaja</h4><p>{d.opis?<FormattedDescription source={descriptionDraft(d)}/>:"Nema opisa."}</p></section>
          <section className="ev-detail-card"><h4>Vremenski raspon</h4><dl><div><dt>{group==="houseEntry"?"Dolazak":"Početak"}</dt><dd>{fmt(d.pocetak)}</dd></div><div><dt>{group==="houseEntry"?"Odlazak":"Kraj"}</dt><dd>{fmt(d.kraj)}</dd></div><div><dt>Voditelj događaja</dt><dd>{d.voditelj || "—"}</dd></div></dl></section>
          <section className="ev-detail-card ev-detail-members"><h4>Sudionici <span>{progress.recorded}/{progress.total}</span></h4>
            {members.length ? <div className="ev-attendance-details">{members.map(id=>{
              const record=timeMap.get(id),range=record&&attendanceRange(record.pocetak,record.kraj);
              return <div key={id}><div><strong>{clanName(id)}</strong>{range&&<small>{fmt(range.pocetak)} – {fmt(range.kraj)}</small>}</div><b className={!record?"ev-attention-text":""}>{record?durationLabel(record.minutes):"Nije uneseno"}</b></div>;
            })}</div>:<p>Nema odabranih članova.</p>}
            {canEdit&&members.length>0&&<button type="button" className="ev-quiet ev-attendance-link" onClick={()=>openTimeEditor(d.id)}>Uredi vremena sudjelovanja</button>}
          </section>
          <section className="ev-detail-card"><h4>Vozila <span>{vehicleNames.length}</span></h4>{vehicleNames.length ? <div className="ev-tags">{vehicleNames.map((name,i) => <span key={i}>{name}</span>)}</div> : <p>Nema odabranih vozila.</p>}</section>
          {connectedTrips.length>0&&<section className="ev-detail-card"><h4>Povezani izlasci vozila <span>{connectedTrips.length}</span></h4><div className="ev-tags">{connectedTrips.map(({v,t})=><Link key={v.id+":"+t.id} to={`/app/${encodeURIComponent(orgId)}/vozila?vozilo=${encodeURIComponent(v.id)}&dogadaj=${encodeURIComponent(d.id)}&operativa=history`}>{v.oznaka||v.model} · {formatLocalDateTime(t.izlazak)} · {t.povratak?"Vraćeno":"Na terenu"}</Link>)}</div></section>}
          <section className="ev-detail-card"><h4>Oprema <span>{equipmentNames.length}</span></h4>{equipmentNames.length ? <div className="ev-tags">{equipmentNames.map((name,i) => <span key={i}>{name}</span>)}</div> : <p>Nema odabrane opreme.</p>}</section>
          {group==="intervention"&&<section className="ev-detail-card"><h4>Podaci o dojavi</h4><dl><div><dt>Oznaka intervencije</dt><dd>{interventionKindLabel(d)}</dd></div><div><dt>Broj dojavnice</dt><dd>{d.brojDojavnice||"Nije evidentirano"}</dd></div></dl></section>}
          {d.razlogUlaska&&group==="houseEntry"&&<section className="ev-detail-card"><h4>Razlog ulaska u vatrogasni dom</h4><p>{d.razlogUlaska}</p></section>}
          {group==="intervention"&&<section className="ev-detail-card"><h4>Sredstva za gašenje i dodatne službe</h4><dl>{interventionDetailRows(d.intervencijaDetalji).map(([label,value])=><div key={label}><dt>{label}</dt><dd style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{value}</dd></div>)}</dl></section>}
          {!!d.intervencijaFotoCount&&<section className="ev-detail-card ev-detail-description"><h4>Fotografije <span>{d.intervencijaFotoCount}</span></h4><PhotoGallery orgId={orgId} event={d}/></section>}
        </div>
        {locked&&<p className="ev-lock-info">Intervencija je zaključana{d.interventionLock?.at?" · "+fmt(d.interventionLock.at):""}. Izmjene i brisanje nisu dopušteni.</p>}
        <div className="ev-detail-footer">
          <button type="button" className="ev-quiet" onClick={() => onPrintPDF(d)}>Izvješće (PDF)</button>
          {(group==="intervention"||locked)&&<InterventionLockAction key={String(locked)} event={d} session={session} canLock={canEdit} canUnlock={canUnlock}/>}
          {!locked&&<button type="button" className="ev-delete" disabled={!canDelete} onClick={() => obrisi(d.id)}>Obriši događaj</button>}
        </div>
      </div>}
    </article>
  );
}

