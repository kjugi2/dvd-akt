// FireTrack – inventar društva u Firestoreu
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { doc, getDoc, deleteDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import useActiveOrg from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import {mayView,mayEdit,mayDelete} from "./permissionsUtils";
import {stockRows,loanItemKey,activeLoan,loanQuantity,roundQty,qtyLabel} from "./evidencijaUtils";
import InventuraIzvjestaji, { printAssetList } from "./InventuraIzvjestaji";
import "./InventuraUI.css";
import {OperationalSection} from "../components/OperationalUI";
import {currentFault} from "./operativaUtils";
import { observeAssets, observeCounters, observeLocations, observeNumberingSettings, saveNumberingSettings, saveLocation, saveAsset } from "../services/inventar";

import {locationOptions,locationValues,assetLocationKey,locationKey} from "./inventoryLocations";
import InventoryQuickEntry from "./InventoryQuickEntry";
import InventoryNameInput from "./InventoryNameInput";
import {equipmentNameCatalog,updateEquipmentName} from "./inventoryNameSuggestions.js";
import InventoryNumberingSettings from "./InventoryNumberingSettings";
import {DEFAULT_INVENTORY_PREFIXES,nextInventoryNumber} from "./inventoryNumbering";

const KATEGORIJE = [
  "Armature", "Cijevi", "Agregati", "Motorne pile", "Pjenilo",
  "Gorivo i mazivo", "Osobna zaštitna oprema", "Ostala oprema",
  "Informatička oprema", "Baterije i punjači", "Alati",
];


const LOKACIJE = ["Spremište", "Ured", "Skladište", "Vozila"];
const PODLOKACIJE = {
  "Spremište": ["Ormar 1", "Ormar 2", "Polica 1", "Polica 2", "Vješalica", "Podna zona"],
  "Ured": ["Radni stol", "Ormarić", "Polica", "Ladica", "Zid"],
  "Skladište": ["Regal 1", "Regal 2", "Regal 3", "Polica 1", "Polica 2", "Kutija", "Podna zona"],
  "Vozila": ["Kabina vozača", "Kabina posade", "L1 – lijevi spremnik 1", "L2 – lijevi spremnik 2", "L3 – lijevi spremnik 3",
    "D1 – desni spremnik 1", "D2 – desni spremnik 2", "D3 – desni spremnik 3", "Stražnji spremnik", "Krov"],
};
const JEDINICE = ["kom", "par", "komplet", "m", "l", "kg"];
const STANJA = ["Ispravno", "Za servis", "Neispravno", "Nije pregledano"];
const STATUSI = ["U uporabi", "Na skladištu", "Zaduženo", "Na servisu", "Izvan uporabe", "Rashodovano"];
const NACINI = ["Kupnja", "Donacija", "Prijenos", "Ostalo"];
const EMPTY = {
  id: "", inv: "", naziv: "", kategorija: "", proizvodac: "", model: "", serijski: "",
  kolicina: 1, jedinica: "kom", lokacija: "", voziloId: "", podlokacija: "", godina: "", datumNabave: "",
  cijena: "", nacinNabave: "", stanje: "Nije pregledano", status: "Na skladištu",
  zaduzenaOsoba: "", zadnjaInventura: "", napomena: "",
};
const FIELDS = [
  ["inv", "Inventarski broj"], ["naziv", "Naziv opreme"], ["kategorija", "Kategorija"],
  ["proizvodac", "Proizvođač"], ["model", "Model / tip"], ["serijski", "Serijski broj"],
  ["kolicina", "Količina"], ["jedinica", "Jedinica mjere"], ["lokacija", "Lokacija"],
  ["voziloId", "Vozilo"], ["podlokacija", "Podlokacija"], ["godina", "Godina proizvodnje"], ["datumNabave", "Datum nabave"],
  ["cijena", "Nabavna cijena po jedinici (€)"], ["nacinNabave", "Način nabave"],
  ["stanje", "Stanje"], ["status", "Status"], ["zaduzenaOsoba", "Zadužena osoba"],
  ["zadnjaInventura", "Datum posljednje inventure"], ["napomena", "Napomena"],
];
const tone = (s) => ({
  Ispravno: "good", "Za servis": "warning", Neispravno: "danger", "Nije pregledano": "muted",
}[s] || "muted");
const normalize = (v) => String(v ?? "").trim().toLocaleLowerCase("hr");
const formatVehicle = (v) => {
  const title = [v.tip, v.model].filter(Boolean).join(" – ") || "Vozilo";
  return title + (v.registracija ? " (" + v.registracija + ")" : "");
};
const fmt = (v) => v === "" || v == null ? "—" : String(v);
const datum = (v) => v ? v.split("-").reverse().join(".") + "." : "—";
const novac = (v) => v === "" || v == null ? "—" : new Intl.NumberFormat("hr-HR", { style: "currency", currency: "EUR" }).format(v);
const csvCell = (v) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // zaustavlja formule pri otvaranju u Excelu
  return '"' + s.replace(/"/g, '""') + '"';
};

function Field({ label, wide = false, children }) {
  return <label className={`inv-field${wide ? " inv-wide" : ""}`}><span>{label}</span>{children}</label>;
}

function StatusBadge({ value }) {
  return <span className={`inv-badge inv-${tone(value)}`}>{value}</span>;
}

function InventoryModal({ title, onClose, children }) {
  useEffect(() => {
    const handler = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);
  return (
    <div className="inv-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="inv-dialog" role="dialog" aria-modal="true" aria-label={title}>
        <div className="inv-dialog-head"><h3>{title}</h3><button type="button" onClick={onClose} aria-label="Zatvori">✕</button></div>
        {children}
      </section>
    </div>
  );
}

export default function Inventura(props) {
  const { orgId, user, role, loading } = useActiveOrg();
  if (loading || !orgId) return <p>Učitavanje evidencije DVD-a...</p>;
  return <InventuraWorkspace key={orgId + ":" + user?.uid} {...props} orgId={orgId} uid={user?.uid} canAdmin={role === "admin" || role === "superadmin"}/>;
}
function InventuraWorkspace({ orgId, uid, canAdmin, vozila = [], clanovi = [] }) {
  const session=useActiveOrg();
  const {data:reservations,readyBy:reservationReady}=useBookData(orgId,["posudbe","skladiste","zaduzenja"]);
  const [orgInfo, setOrgInfo] = useState(null);
  const [tab, setTab] = useState(()=>window.matchMedia("(max-width: 800px)").matches?"quick":"assets");
  const [locationConfig,setLocationConfig]=useState([]),[locationsReady,setLocationsReady]=useState(false);
  useEffect(() => {
    let alive = true;
    if (orgId) {
      getDoc(doc(db, "orgs", orgId)).then((snap) => {
        if (alive) setOrgInfo({ id: orgId, name: snap.data()?.name || orgId });
      }).catch(() => {
        if (alive) setOrgInfo({ id: orgId, name: orgId });
      });
    }
    return () => { alive = false; };
  }, [orgId]);
  const orgName = orgInfo && orgInfo.id === orgId ? orgInfo.name : orgId || "Vatrogasno društvo";
  const [items, setItems] = useState([]);
  const nameCatalog = useMemo(()=>equipmentNameCatalog(items,KATEGORIJE),[items]);
  const [effectiveCounters, setNumberCounters] = useState({});
  const [numbering,setNumbering]=useState({prefixes:{...DEFAULT_INVENTORY_PREFIXES},updatedAt:null}),[numberingReady,setNumberingReady]=useState(false);
  const [itemsReady, setItemsReady] = useState(false);
  const [countersReady, setCountersReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const fail = (err) => setLoadError("Čitanje inventara nije uspjelo: " + err.message);
    const stopItems = observeAssets(db, orgId, (data) => { setItems(data.map((r) => ({ ...EMPTY, ...r }))); setItemsReady(true); }, fail);
    const stopCounters = observeCounters(db, orgId, (data) => { setNumberCounters(data); setCountersReady(true); }, fail);
    const stopLocations=observeLocations(db,orgId,data=>{setLocationConfig(data);setLocationsReady(true);},fail);
    const stopNumbering=observeNumberingSettings(db,orgId,data=>{setNumbering(data);setNumberingReady(true);},fail);
    return () => { stopItems(); stopCounters(); stopLocations(); stopNumbering(); };
  }, [orgId]);
  const ready = itemsReady && countersReady && locationsReady && numberingReady && !loadError;
  const canEdit=mayEdit(session,"inventar");
  const {data:movementData,readyBy:movementReady}=useBookData(orgId,["inventarPremjestanja"]);
  const posudeno=useMemo(()=>{const map=new Map();if(!reservationReady.posudbe||!itemsReady)return map;for(const row of reservations.posudbe.filter(activeLoan)){const key=loanItemKey(row,stockRows(reservations.skladiste),items);map.set(key,roundQty((map.get(key)||0)+loanQuantity(row)));}return map;},[reservations.posudbe,reservations.skladiste,items,reservationReady.posudbe,itemsReady]);
  const borrowed=item=>posudeno.get(loanItemKey({inventarId:item.id},stockRows(reservations.skladiste),items))||0;
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedVehicleId = searchParams.get("vozilo") || "";
  const linkedAssetId = searchParams.get("oprema") || "";
  useEffect(()=>{if(searchParams.get("operativa")||linkedAssetId||linkedVehicleId)setTab("assets");else if(searchParams.get("brzi"))setTab("quick");},[searchParams]);
  const [localLocation, setLocalLocation] = useState("");
  const location = linkedVehicleId ? "vehicle:" + linkedVehicleId : localLocation;
  function setLocation(value) {
    const next = new URLSearchParams(searchParams);
    if (value.startsWith("vehicle:")) {
      next.set("vozilo", value.slice(8));
      setLocalLocation("");
      setSearchParams(next, {replace:true});
    } else {
      setLocalLocation(value);
      if (linkedVehicleId) {
        next.delete("vozilo");
        setSearchParams(next, {replace:true});
      }
    }
  }
  const [condition, setCondition] = useState("");
  const [status, setStatus] = useState("");
  const [sortKey, setSortKey] = useState("inv");
  const [ascending, setAscending] = useState(true);
  const [draft, setDraft] = useState(null);
  const [manualCategory,setManualCategory]=useState(false);
  const [detailId, setDetailId] = useState(null);
  const [move,setMove]=useState(null);
  const [error, setError] = useState("");

  // Vozila dobivamo iz već postojeće pretplate na vozila aktivnog DVD-a u AppLayoutu.
  const vehicles = useMemo(() => (Array.isArray(vozila) ? vozila : [])
    .filter((v) => v && v.id)
    .map((v) => ({ id: String(v.id), label: formatVehicle(v) }))
    .sort((a, b) => a.label.localeCompare(b.label, "hr")), [vozila]);
  const vehicleName = (id) => vehicles.find((v) => v.id === String(id))?.label || "Vozilo nije dostupno";
  const options=useMemo(()=>locationOptions(locationConfig,vehicles,items),[locationConfig,vehicles,items]);
  const allLocations=[...new Set([...options.map(o=>o.name),"Vozila"])];
  const locationName = (item) => item.lokacija === "Vozila" ? vehicleName(item.voziloId) : item.lokacija;
  const detail = items.find((item) => item.id === detailId);
  const filtered = useMemo(() => {
    const q = normalize(query);
    return items.filter((item) => {
      return (!linkedAssetId || item.id === linkedAssetId || item.inv === linkedAssetId)
        && (!q || [item.inv, item.naziv, item.kategorija, item.serijski, item.proizvodac, item.model, item.lokacija, locationName(item), item.podlokacija].some((v) => normalize(v).includes(q)))
        && (!category || item.kategorija === category)
        && (!location || (location.startsWith("vehicle:") ? item.lokacija === "Vozila" && item.voziloId === location.slice(8) : item.lokacija === location))
        && (!condition || item.stanje === condition)
        && (!status || item.status === status);
    }).sort((a, b) => {
      const diff = sortKey === "kolicina" ? a.kolicina - b.kolicina :
        String((sortKey === "lokacija" ? locationName(a) : a[sortKey]) ?? "").localeCompare(String((sortKey === "lokacija" ? locationName(b) : b[sortKey]) ?? ""), "hr", { numeric: true, sensitivity: "base" });
      return ascending ? diff : -diff;
    });
  }, [items, query, category, location, condition, status, sortKey, ascending, vehicles, linkedAssetId]);

  const activeItems = items.filter((item) => item.status !== "Rashodovano");
  const stats = [
    { label: "Aktivne stavke", count: activeItems.length, tone: "muted" },
    { label: "Ispravne stavke", count: activeItems.filter((i) => i.stanje === "Ispravno").length, tone: "good" },
    { label: "Za servis", count: activeItems.filter((i) => i.stanje === "Za servis").length, tone: "warning" },
    { label: "Neispravne stavke", count: activeItems.filter((i) => i.stanje === "Neispravno").length, tone: "danger" },
  ];

  function sortBy(key) {
    if (sortKey === key) setAscending((v) => !v);
    else { setSortKey(key); setAscending(true); }
  }
  function sortLabel(key, title) {
    return <button type="button" className="inv-sort" onClick={() => sortBy(key)} aria-label={`Sortiraj po: ${title}`}>{title}{sortKey === key ? (ascending ? " ↑" : " ↓") : " ↕"}</button>;
  }
  function resetFilters() {
    setQuery(""); setCategory(""); setLocalLocation(""); setCondition(""); setStatus("");
    const next = new URLSearchParams(searchParams);
    next.delete("vozilo"); next.delete("oprema"); setSearchParams(next, {replace:true});
  }
  function openForm(item = null, preset = null) {
    if (!ready || busy || !canEdit) return;
    setError("");
    setDetailId(null);
    setManualCategory(!!item||!!preset?.kategorija);
    setDraft(item ? { ...item,numberMode:"keep",numberInput:item.inv||"" } : { ...EMPTY,kategorija:"Ostala oprema",numberMode:"later",numberInput:"",...preset });
  }
  function closeForm() { if (busy) return; setError(""); setDraft(null); }
  function change(key, value) {
    if(key==="kategorija")setManualCategory(true);
    setDraft((old) => ({
      ...old, [key]: value,
      ...(key === "lokacija" && old.lokacija !== value ? { voziloId: "", podlokacija: "" } : {}),
      ...(key === "voziloId" && old.voziloId !== value ? { podlokacija: "" } : {}),
    }));
    setError("");
  }
  function changeName(name,selected=null){
    setDraft(old=>updateEquipmentName(old,name,nameCatalog,manualCategory,selected));
    if(selected?.category)setManualCategory(false);
    setError("");
  }
  async function submit(e) {
    e.preventDefault();
    if (busy || !ready || !canEdit) return;
    const data = Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, typeof value === "string" ? value.trim() : value]));
    if (!data.naziv || !KATEGORIJE.includes(data.kategorija) || !allLocations.includes(data.lokacija)) return setError("Unesi naziv i odaberi kategoriju i lokaciju.");
    if (data.lokacija === "Vozila" && !vehicles.some((v) => v.id === data.voziloId)) return setError("Odaberi vozilo iz evidencije svojeg DVD-a.");
    if (data.lokacija !== "Vozila") data.voziloId = "";
    if (data.kolicina === "" || !Number.isFinite(Number(data.kolicina)) || Number(data.kolicina) < 0) return setError("Količina mora biti broj jednak ili veći od nule.");
    data.kolicina = Number(data.kolicina);
    if (["kom", "par", "komplet"].includes(data.jedinica) && !Number.isInteger(data.kolicina)) return setError("Za komade, parove i komplete upiši cijeli broj.");
    if (data.serijski && (data.kolicina !== 1 || data.jedinica !== "kom")) return setError("Oprema sa serijskim brojem evidentira se kao jedan komad.");
    if (data.cijena !== "") {
      data.cijena = Number(data.cijena);
      if (!Number.isFinite(data.cijena) || data.cijena < 0) return setError("Nabavna cijena mora biti nenegativan broj.");
    }
    setBusy(true);
    try {
      await saveAsset(db, orgId, uid, data);
      setError(""); setDraft(null);
    } catch (err) {
      setError("Spremanje nije uspjelo: " + err.message);
    } finally { setBusy(false); }
  }
  async function remove(item) {
    if (busy || item.status === "Rashodovano" || !ready || !canEdit) return;
    if (!window.confirm(`Rashodovati stavku „${item.naziv}“? Inventarski broj i povijest ostaju sačuvani.`)) return;
    setBusy(true); setError("");
    try {
      await saveAsset(db, orgId, uid, { ...item, status: "Rashodovano" });
      setDetailId(null);
    } catch (err) { setError("Rashodovanje nije uspjelo: " + err.message); }
    finally { setBusy(false); }
  }
  function exportListPdf() {
    const scope = [
      location ? (location.startsWith("vehicle:") ? vehicleName(location.slice(8)) : location) : "Sve lokacije",
      category || "Sve kategorije",
      condition, status, query ? "Pretraga: " + query : "",
    ].filter(Boolean).join(" · ");
    printAssetList({ rows: filtered, orgName, scope, locationName });
  }
  function exportCSV() {
    const csv = [FIELDS.map(([, title]) => csvCell(title)).join(";"), ...filtered.map((item) => FIELDS.map(([key]) => csvCell(key === "voziloId" ? (item.lokacija === "Vozila" ? vehicleName(item.voziloId) : "") : item[key])).join(";"))].join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a");
    link.href = url; link.download = "FireTrack-inventar.csv"; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const selectFilter = (value, setter, placeholder, options) => (
    <select value={value} onChange={(e) => setter(e.target.value)} aria-label={placeholder}>
      <option value="">{placeholder}</option>
      {options.map((option) => <option key={option} value={option}>{option}</option>)}
    </select>
  );
  const input = (key, type = "text", props = {}) => <input type={type} value={draft[key]} onChange={(e) => change(key, e.target.value)} {...props}/>;
  const select = (key, options, empty = false) => <select value={draft[key]} onChange={(e) => change(key, e.target.value)}>{empty && <option value="">Odaberi...</option>}{options.map((option) => <option key={option} value={option}>{option}</option>)}</select>;

  return (
    <div className="inv-page">
      <style>{STYLES}</style>
      <header className="inv-heading">
        <div><h2>Inventura</h2><p>Popis i evidencija imovine vatrogasnog društva</p></div>
        {tab === "assets" && <div className="inv-actions">
          <button type="button" className="btn-secondary" disabled={!ready} onClick={() => setTab("count")}>Nova inventura / zaključavanje</button>
          <button type="button" className="btn-secondary" onClick={exportListPdf} disabled={!filtered.length}>Ispis / PDF popisa</button>
          <button type="button" className="btn-secondary" disabled={!ready || !filtered.length} onClick={exportCSV}>Izvoz CSV</button>
          <button type="button" disabled={!ready || busy || !canEdit} onClick={() => openForm()}>+ Dodaj opremu</button>
        </div>}
      </header>
      {loadError ? <div className="inv-error" role="alert">{loadError} Osvježi stranicu za ponovni pokušaj.</div> :
        !ready ? <div className="inv-notice">Učitavanje inventara iz baze…</div> : null}
      <nav className="inv-tabs" aria-label="Inventura">
        {[["quick","Brzi unos i lokacije"],["assets", "Popis imovine"], ["count", "Provođenje inventure"], ["archive", "Arhiva inventura"],["numbering","Inventarni brojevi"]].map(([key, label]) => <button key={key} type="button" className={"inv-tab" + (tab === key ? " inv-active" : "")} aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>)}
      </nav>
      {tab==="quick"&&ready&&<InventoryQuickEntry prefixes={numbering.prefixes} counters={effectiveCounters} options={options} items={items} categories={KATEGORIJE} nameCatalog={nameCatalog} canEdit={canEdit} canDelete={mayDelete(session,"inventar")} onDetails={id=>setDetailId(id)} onSave={data=>saveAsset(db,orgId,uid,{...EMPTY,...data})} onLocation={entry=>saveLocation(db,orgId,uid,entry)} onRemoveLocation={entry=>deleteDoc(doc(db,"orgs",orgId,"inventarLokacije",entry.id))}/> }
      {tab==="numbering"&&ready&&<InventoryNumberingSettings settings={numbering} counters={effectiveCounters} canEdit={canEdit} onSave={(prefixes,expected)=>saveNumberingSettings(db,orgId,uid,prefixes,expected)}/>}
      {tab === "assets" && <OperationalSection orgId={orgId} scope="equipment" linkedId={linkedAssetId}/>}
      {tab === "assets" && ready && <>
      <div className="inv-stats">
        {stats.map((s) => <div key={s.label} className={`inv-stat inv-${s.tone}`}><span>{s.label}</span><strong>{s.count}</strong></div>)}
      </div>
      <div className="inv-list">
        <div className="inv-list-heading"><h3>Popis imovine</h3><span>{filtered.length} od {items.length} stavki</span></div>
        <div className="inv-filters">
          <input type="search" className="inv-search" placeholder="Pretraži naziv, inv. broj, lokaciju…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Pretraži inventar"/>
          {selectFilter(category, setCategory, "Sve kategorije", KATEGORIJE)}
          <select value={location} onChange={(e) => setLocation(e.target.value)} aria-label="Sve lokacije">
            <option value="">Sve lokacije</option>
            {allLocations.filter((loc) => loc !== "Vozila").map((loc) => <option key={loc} value={loc}>{loc}</option>)}
            <optgroup label="Vozila">
              <option value="Vozila">Sva vozila</option>
              {linkedVehicleId && !vehicles.some(v => v.id === linkedVehicleId) && <option value={"vehicle:" + linkedVehicleId}>Vozilo iz poveznice</option>}
              {vehicles.map((v) => <option key={v.id} value={"vehicle:" + v.id}>{v.label}</option>)}
            </optgroup>
          </select>
          {selectFilter(condition, setCondition, "Sva stanja", STANJA)}
          {selectFilter(status, setStatus, "Svi statusi", STATUSI)}
          {(query || category || location || condition || status || linkedAssetId) && <button type="button" className="btn-secondary" onClick={resetFilters}>Očisti filtre</button>}
        </div>
        {linkedAssetId && <div className="inv-notice">Prikaz povezane opreme: {linkedAssetId}</div>}
        <div className="table-wrap inv-table-wrap">
          <table className="inv-table">
            <thead><tr>
              <th>{sortLabel("inv", "Inv. broj")}</th>
              <th>{sortLabel("naziv", "Naziv opreme")}</th>
              <th>{sortLabel("kategorija", "Kategorija")}</th>
              <th>{sortLabel("lokacija", "Lokacija / pozicija")}</th>
              <th>{sortLabel("kolicina", "Količina")}</th>
              <th>Stanje</th><th>Status</th><th>Akcije</th>
            </tr></thead>
            <tbody>
              {filtered.map((item) => (
                <tr key={item.id}>
                  <td className="inv-id">{fmt(item.inv)}</td>
                  <td><button type="button" className="inv-name" onClick={() => setDetailId(item.id)}>{item.naziv}</button>{(item.proizvodac || item.model) && <small>{[item.proizvodac, item.model].filter(Boolean).join(" ")}</small>}</td>
                  <td>{item.kategorija}</td>
                  <td>{locationName(item)}{item.podlokacija && <small>{item.podlokacija}</small>}</td>
                  <td className="inv-qty">{item.kolicina.toLocaleString("hr-HR")} <span>{item.jedinica}</span></td>
                  <td><StatusBadge value={item.stanje}/></td>
                  <td><span className="inv-status">{item.status}</span>{reservationReady.posudbe&&borrowed(item)>0&&<small className="inv-borrowed">Posuđeno {qtyLabel(borrowed(item))} {item.jedinica}</small>}</td>
                  <td><div className="inv-actions"><button type="button" className="btn-secondary inv-small" onClick={() => setDetailId(item.id)}>Detalji</button><button type="button" className="btn-secondary inv-small" disabled={!canEdit} onClick={() => openForm(item)}>Uredi</button></div></td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={8} className="inv-empty">Nema stavki koje odgovaraju odabranim filtrima.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      </>}
      {ready && tab!=="quick" && tab!=="numbering" && <InventuraIzvjestaji uid={uid} canAdmin={canAdmin} orgId={orgId} tab={tab} onTab={setTab} items={items} categories={KATEGORIJE} locations={allLocations} vehicles={vehicles} locationName={locationName} orgName={orgName} clanovi={clanovi}/>}
      {detail && <InventoryModal title={detail.naziv} onClose={() => setDetailId(null)}>
        <div className="inv-dialog-body">
          <div className="inv-detail-summary"><span className="inv-id">{fmt(detail.inv)}</span><StatusBadge value={detail.stanje}/><span className="inv-status">{detail.status}</span></div>
          <div style={{display:"flex",flexWrap:"wrap",gap:10,marginBottom:14}}>
            {mayView(session,"qrOprema")&&<Link className="btn-secondary" to={`/app/${orgId}/qr-oprema?oprema=${encodeURIComponent(detail.id)}`}>QR naljepnica</Link>}<Link className="btn-secondary" to={`/app/${orgId}/kontrolna-knjiga?oprema=${encodeURIComponent(detail.id)}`}>Kontrolna knjiga opreme</Link>
            <Link className="btn-secondary" to={`/app/${orgId}/knjiga-zaduzenja?oprema=${encodeURIComponent(detail.id)}`}>Knjiga zaduženja</Link>
            {mayView(session,"posudbe")&&<Link className="btn-secondary" to={`/app/${orgId}/posudbe?oprema=${encodeURIComponent(detail.id)}`}>Posudbe{borrowed(detail)>0?" · "+qtyLabel(borrowed(detail))+" "+detail.jedinica:""}</Link>}
            {mayEdit(session,"posudbe")&&<Link className="btn-secondary" to={`/app/${orgId}/posudbe?novi=1&oprema=${encodeURIComponent(detail.id)}`}>Posudi opremu</Link>}
            {detail.status!=="Rashodovano"&&<Link className="btn-secondary" onClick={()=>setDetailId(null)} to={`/app/${orgId}/inventura?oprema=${encodeURIComponent(detail.id)}&operativa=${currentFault(detail)?"faultEnd":"faultStart"}&izvor=inventar&stavka=${encodeURIComponent(detail.id)}`}>{currentFault(detail)?"Evidentiraj popravak":"Prijavi kvar"}</Link>}
            <Link className="btn-secondary" onClick={()=>setDetailId(null)} to={`/app/${orgId}/inventura?oprema=${encodeURIComponent(detail.id)}&operativa=history`}>Povijest kvarova</Link>
          </div>
          <div className="inv-actions" style={{marginBottom:12}}>{canEdit&&<button type="button" onClick={()=>{setMove({item:detail,key:assetLocationKey(detail),position:detail.podlokacija||""});setDetailId(null);setError("");}}>Premjesti opremu</button>}</div>
          <div className="inv-details">
            {FIELDS.filter(([key]) => !["naziv", "inv", "stanje", "status"].includes(key) && (key !== "voziloId" || detail.lokacija === "Vozila")).map(([key, title]) => <div key={key} className={key === "napomena" ? "inv-wide" : ""}><span>{title}</span><strong>{key === "voziloId" ? vehicleName(detail.voziloId) : key === "cijena" ? novac(detail[key]) : ["datumNabave", "zadnjaInventura"].includes(key) ? datum(detail[key]) : fmt(detail[key])}</strong></div>)}
          </div>
          <h4>Povijest premještanja</h4>
          {movementReady.inventarPremjestanja?movementData.inventarPremjestanja.filter(m=>m.assetId===detail.id).sort((a,b)=>(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0)).map(m=><div className="inv-move-record" key={m.id}><strong>{[locationName(m.from),m.from.podlokacija].filter(Boolean).join(" / ")} → {[locationName(m.to),m.to.podlokacija].filter(Boolean).join(" / ")}</strong><small>{m.createdAt?.toDate().toLocaleString("hr-HR")} · {m.kolicina} {m.jedinica} · {m.createdBy===uid?(session.fullName||session.user?.displayName||session.user?.email||m.createdBy):m.createdBy}</small></div>):<p>Podaci se učitavaju.</p>}
        </div>
        {error && <div className="inv-error" role="alert">{error}</div>}
        <div className="inv-dialog-footer"><button type="button" className="btn-danger inv-delete" disabled={!canEdit || busy || detail.status === "Rashodovano" || !!currentFault(detail)} onClick={() => remove(detail)}>Rashoduj stavku</button><button type="button" className="btn-secondary" disabled={busy} onClick={() => {setDetailId(null);setError("");}}>Zatvori</button><button type="button" disabled={!canEdit} onClick={() => openForm(detail)}>Uredi</button></div>
      </InventoryModal>}
      {move&&<InventoryModal title="Premjesti opremu" onClose={()=>{if(!busy){setMove(null);setError("");}}}>
        <form className="inv-form" onSubmit={async e=>{e.preventDefault();if(busy||!canEdit)return;setBusy(true);setError("");try{await saveAsset(db,orgId,uid,{...move.item,...locationValues(options.find(o=>o.key===move.key),move.position)});setMove(null);}catch(e){setError(e.message);}finally{setBusy(false);}}}>
         <div className="inv-dialog-body"><h4>{move.item.naziv} · {move.item.kolicina} {move.item.jedinica}</h4>
          <p>Trenutno: {locationName(move.item)}{move.item.podlokacija?" / "+move.item.podlokacija:""}</p>
          <div className="inv-fields"><Field label="Nova lokacija" wide><select required value={move.key} onChange={e=>setMove(m=>({...m,key:e.target.value,position:""}))}>{options.map(o=><option key={o.key} value={o.key}>{o.label}</option>)}</select></Field>
          <Field label="Nova podlokacija" wide><input list="inv-move-positions" value={move.position} onChange={e=>setMove(m=>({...m,position:e.target.value}))}/><datalist id="inv-move-positions">{(options.find(o=>o.key===move.key)?.positions||[]).map(p=><option key={p}>{p}</option>)}</datalist></Field></div>
          <p>Premješta se cijela evidentirana količina. Inventarni broj i QR ostaju isti.</p>{error&&<div className="inv-error" role="alert">{error}</div>}
         </div><div className="inv-dialog-footer"><button type="button" className="btn-secondary" disabled={busy} onClick={()=>setMove(null)}>Odustani</button><button type="submit" disabled={busy||!move.key||move.key===assetLocationKey(move.item)&&move.position.trim()===(move.item.podlokacija||"")}>Premjesti</button></div>
        </form></InventoryModal>}
      {draft && <InventoryModal title={draft.id ? "Uredi inventarsku stavku" : "Dodaj inventarsku stavku"} onClose={closeForm}>
        <form className="inv-form" onSubmit={submit}>
          <div className="inv-dialog-body">
            <h4>Osnovni podaci</h4>
            <div className="inv-fields">
              {draft.id?<Field label="Naziv opreme *" wide>{input("naziv", "text", { required: true, autoFocus: true, placeholder: "npr. Tlačna cijev C52" })}</Field>:<InventoryNameInput className="inv-field inv-wide" autoFocus value={draft.naziv} catalog={nameCatalog} onChange={changeName} onSelect={option=>changeName(option.name,option)}/>}
              <Field label="Kategorija *">{select("kategorija", KATEGORIJE, true)}</Field>
              <Field label="Inventarski broj" wide>
                {draft.id&&draft.inv&&<small>Trenutno: {draft.inv}. QR i povijest ostaju povezani.</small>}
                <select value={draft.numberMode} onChange={e=>change("numberMode",e.target.value)}>
                 {draft.id&&<option value="keep">Zadrži trenutačni broj{!draft.inv?" (bez broja)":""}</option>}
                 {!draft.id&&<option value="later">Dodijeli kasnije</option>}
                 <option value="manual">Upiši / promijeni broj</option><option value="auto">Generiraj broj</option>
                </select>
                {draft.numberMode==="manual"&&input("numberInput","text",{required:true,maxLength:40,placeholder:"npr. A013"})}
                {draft.numberMode==="auto"&&<small>Sljedeći slobodan broj: približno {nextInventoryNumber(draft.kategorija,effectiveCounters,numbering.prefixes)}.</small>}
              </Field>
              <Field label="Proizvođač">{input("proizvodac")}</Field><Field label="Model / tip">{input("model")}</Field>
              <Field label="Serijski broj">{input("serijski")}</Field><Field label="Godina proizvodnje">{input("godina", "number", { min: 1900, max: 2100, step: 1, placeholder: "npr. 2022" })}</Field>
            </div>
            <h4>Lokacija i količina</h4>
            <div className="inv-fields">
              <Field label="Lokacija *">{select("lokacija", allLocations, true)}</Field>
              {draft.lokacija === "Vozila" && <Field label="Vozilo *">
                <select required value={draft.voziloId} onChange={(e) => change("voziloId", e.target.value)}>
                  <option value="">Odaberi vozilo…</option>
                  {vehicles.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
                </select>
                {!vehicles.length && <small style={{ fontWeight: 400, color: "var(--ft-muted,#777)" }}>Nema učitanih vozila; provjeri karticu Vozila.</small>}
              </Field>}
              <Field label="Podlokacija / pozicija">
                {input("podlokacija", "text", { list: "inv-positions", placeholder: draft.lokacija ? "Odaberi ili upiši vlastitu poziciju" : "Prvo odaberi lokaciju", disabled: !draft.lokacija })}
                <datalist id="inv-positions">{([...new Set([...(options.find(o=>o.key===assetLocationKey(draft))?.positions||[]),...(PODLOKACIJE[draft.lokacija]||[])])]).map((p) => <option key={p} value={p}/>)}</datalist>
              </Field>
              <Field label="Količina *">{input("kolicina", "number", { required: true, min: 0, step: "any" })}</Field>
              <Field label="Jedinica mjere">{select("jedinica", JEDINICE)}</Field>
              <Field label="Stanje">{select("stanje", STANJA)}</Field><Field label="Status">{select("status", STATUSI)}</Field>
              <Field label="Zadužena osoba" wide>{input("zaduzenaOsoba")}</Field>
            </div>
            <h4>Nabava i dodatni podaci</h4>
            <div className="inv-fields">
              <Field label="Datum nabave">{input("datumNabave", "date")}</Field>
              <Field label="Nabavna cijena po jedinici (€)">{input("cijena", "number", { min: 0, step: "0.01", placeholder: "Opcionalno" })}</Field>
              <Field label="Način nabave">{select("nacinNabave", NACINI, true)}</Field>
              <Field label="Posljednja inventura">{input("zadnjaInventura", "date")}</Field>
              <Field label="Napomena" wide><textarea rows={3} value={draft.napomena} onChange={(e) => change("napomena", e.target.value)}/></Field>
            </div>
            {error && <div className="inv-error" role="alert">{error}</div>}
          </div>
          <div className="inv-dialog-footer"><button type="button" className="btn-secondary" disabled={busy} onClick={closeForm}>Odustani</button><button type="submit" disabled={busy}>{busy ? "Spremanje…" : draft.id ? "Spremi izmjene" : "Dodaj stavku"}</button></div>
        </form>
      </InventoryModal>}
    </div>
  );
}

// Sve prilagodbe su ograničene na Inventuru i ne mijenjaju postojeće stilove aplikacije.
const STYLES = `
.inv-page { color: var(--ft-text-222222,#222); max-width: 100%; padding: 2px 0 24px; }
.inv-heading, .inv-list-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.inv-heading h2 { font-size: 25px; margin: 0 0 6px !important; }
.inv-heading p { color: var(--ft-text-666666,#666); font-size: 14px; margin: 0; }
.inv-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.inv-notice { margin: 16px 0; background: var(--ft-bg-f7f7f7,#f7f7f7); border: 1px solid var(--ft-line-e6e6e6,#e6e6e6); border-left: 3px solid #777; padding: 11px 14px; border-radius: 6px; font-size: 13px; color: var(--ft-text-555555,#555); }
.inv-tabs { display: flex; flex-wrap: wrap; gap: 7px; padding-bottom: 12px; margin-bottom: 16px; border-bottom: 1px solid var(--ft-line-e5e5e5,#e5e5e5); }
.inv-page button.inv-tab { background: var(--ft-bg-f3f3f3,#f3f3f3) !important; color: var(--ft-text-444444,#444) !important; border: 1px solid var(--ft-line-dddddd,#ddd); }
.inv-page button.inv-tab.inv-active { background: #555 !important; color: #fff !important; border-color: #555; }
.inv-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-bottom: 24px; }
.inv-stat { padding: 14px 16px; border-radius: 8px; border: 1px solid rgba(0,0,0,.06); display: grid; gap: 8px; }
.inv-stat span { font-size: 13px; font-weight: 600; }
.inv-stat strong { font-size: 30px; line-height: 1; }
.inv-muted { color: var(--ft-text-555555,#555); background: var(--ft-bg-f2f2f2,#f2f2f2); }
.inv-good { color: var(--ft-text-26713c,#26713c); background: var(--ft-bg-e9f5ec,#e9f5ec); }
.inv-warning { color: var(--ft-text-8a5a00,#8a5a00); background: var(--ft-bg-fff3da,#fff3da); }
.inv-danger { color: var(--ft-text-a52822,#a52822); background: var(--ft-bg-fcebea,#fcebea); }
.inv-list-heading { margin: 0 0 11px; }
.inv-list-heading h3 { margin: 0; font-size: 18px; }
.inv-list-heading > span { color: var(--ft-text-666666,#666); font-size: 13px; }
.inv-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 12px; }
.inv-page .inv-filters input, .inv-page .inv-filters select { min-width: 0; flex: 1 1 135px; max-width: 100%; height: 39px; }
.inv-page .inv-filters .inv-search { flex: 2 1 245px; }
.inv-table-wrap { max-width: 100%; }
.inv-page .inv-table { min-width: 950px; font-size: 13px; }
.inv-table th, .inv-table td { vertical-align: middle; }
.inv-table th { white-space: nowrap; }
.inv-table td { padding: 12px 10px; }
.inv-table small { display: block; color: var(--ft-text-777777,#777); margin-top: 4px; font-size: 12px; }
.inv-page button.inv-sort, .inv-page button.inv-name { background: transparent !important; color: inherit !important; padding: 0; border: 0; text-align: left; font-size: inherit; border-radius: 0; }
.inv-page button.inv-sort { font-weight: 600; white-space: nowrap; }
.inv-page button.inv-name { font-weight: 600; }
.inv-page button.inv-name:hover { text-decoration: underline; }
.inv-id { font-variant-numeric: tabular-nums; color: var(--ft-text-666666,#666); font-weight: 600; white-space: nowrap; }
.inv-qty { font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.inv-qty span { font-weight: 400; color: var(--ft-text-666666,#666); }
.inv-badge, .inv-status { display: inline-block; font-size: 12px; border-radius: 6px; padding: 5px 8px; white-space: nowrap; }
.inv-badge { font-weight: 600; }
.inv-status { background: var(--ft-bg-f2f2f2,#f2f2f2); color: var(--ft-text-555555,#555); }
.inv-table .inv-actions { flex-wrap: nowrap; }
.inv-page button.inv-small { font-size: 12px; padding: 6px 8px; white-space: nowrap; }
.inv-empty { text-align: center; color: var(--ft-text-777777,#777); padding: 30px !important; }
.inv-overlay { position: fixed; inset: 0; z-index: 3000; background: rgba(0,0,0,.45); display: flex; align-items: center; justify-content: center; padding: 18px; }
.inv-dialog { width: min(840px, 100%); max-height: 90vh; background: var(--ft-bg-ffffff,white); color: var(--ft-text-222222,#222); border-radius: 10px; box-shadow: 0 16px 50px #0004; display: flex; flex-direction: column; overflow: hidden; }
.inv-dialog-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 15px 20px; border-bottom: 1px solid var(--ft-line-e5e5e5,#e5e5e5); }
.inv-dialog-head h3 { margin: 0; font-size: 18px; }
.inv-dialog-body { padding: 16px 20px; overflow-y: auto; min-height: 0; }
.inv-form { display: flex; flex-direction: column; min-height: 0; }
.inv-dialog-footer { display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 12px 20px; border-top: 1px solid var(--ft-line-e5e5e5,#e5e5e5); flex-wrap: wrap; }
.inv-dialog-footer .inv-delete { margin-right: auto; }
.inv-dialog h4 { margin: 0 0 12px; font-size: 15px; color: var(--ft-text-333333,#333); }
.inv-dialog h4:not(:first-child) { margin-top: 20px; padding-top: 16px; border-top: 1px solid var(--ft-line-eeeeee,#eee); }
.inv-fields, .inv-details { display: grid; grid-template-columns: 1fr 1fr; gap: 13px 15px; }
.inv-field { display: grid; gap: 6px; min-width: 0; font-size: 13px; font-weight: 600; }
.inv-dialog .inv-field input, .inv-dialog .inv-field select, .inv-dialog .inv-field textarea { min-width: 0; width: 100%; font-size: 14px; font-weight: 400; padding: 9px 10px; }
.inv-page .inv-dialog .inv-auto-number { background: var(--ft-bg-f3f3f3,#f3f3f3); font-weight: 600; color: var(--ft-text-333333,#333); font-variant-numeric: tabular-nums; }
.inv-wide { grid-column: 1 / -1; }
.inv-detail-summary { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 16px; }
.inv-details > div { background: var(--ft-bg-f8f8f8,#f8f8f8); border: 1px solid var(--ft-line-eeeeee,#eee); border-radius: 6px; padding: 10px 12px; display: grid; gap: 5px; min-width: 0; overflow-wrap: anywhere; }
.inv-details span { display: block; font-size: 12px; color: var(--ft-text-777777,#777); }
.inv-details strong { font-weight: 600; font-size: 14px; white-space: pre-wrap; }
.inv-error { border: 1px solid var(--ft-line-eab9b6,#eab9b6); background: var(--ft-bg-fcebea,#fcebea); color: var(--ft-text-a52822,#a52822); border-radius: 6px; margin-top: 14px; padding: 10px 12px; font-size: 13px; }
@media (max-width: 1000px) { .inv-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 600px) { .inv-fields, .inv-details { grid-template-columns: 1fr; } .inv-dialog-body { padding: 12px; } .inv-heading { align-items: flex-start; } .inv-stat { padding: 12px; } .inv-stat strong { font-size: 24px; } }
`;
