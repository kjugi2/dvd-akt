// src/pages/Dogadaji.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import { Link,useParams, useSearchParams } from "react-router-dom";
import DatePicker from "react-datepicker";
import { format, parseISO, isValid, differenceInMinutes } from "date-fns";
import hr from "date-fns/locale/hr";
import "react-datepicker/dist/react-datepicker.css";
import "./Dogadaji.css";
import {removeOperationalEvent} from "../services/evidencije";
import {formatLocalDateTime} from "./operativaUtils";
import {
  foldText, eventDate, eventDuration, memberIds, memberMinutes, durationLabel,
  categoryName, categoryOptions, filterEvents, eventSummary, parseMemberTime, activityTone,
} from "./dogadajiUtils";


import {
  DogadajiAPI,
  OpremaAPI,
  AktivnostiAPI,
  AktivnostiKategorijeAPI,
} from "../services/db";

export default function Dogadaji({ dogadaji, clanovi, vozila }) {
  const { orgId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const vehicleFilter = searchParams.get("vozilo") || "";
  const linkedEvent = searchParams.get("dogadaj") || "";
  const startNew = searchParams.get("novi") === "1";

  // UI
  const [showForm, setShowForm] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const [filters, setFilters] = useState({ query: "", year: "", month: "", category: "", sort: "newest" });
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
  const [katList, setKatList] = useState([]);
  const [activityList, setActivityList] = useState([]);

  // forma
  const [naziv, setNaziv] = useState("");
  const [pocetak, setPocetak] = useState(null);
  const [kraj, setKraj] = useState(null);
  const [lokacija, setLokacija] = useState("");
  const [katId, setKatId] = useState("");
  const [vrstaId, setVrstaId] = useState("");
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

  useEffect(() => {
    if (!orgId) return;
    let alive = true, unsub;
    AktivnostiKategorijeAPI.subscribe(orgId, rows => {
      if (alive) setKatList(rows.map(r => ({id:r.id,naziv:r.naziv || ""})));
    }).then(stop => {if(alive) unsub=stop;else stop?.();})
      .catch(error => console.error("Kategorije:",error));
    return () => {alive=false;unsub?.();};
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
  const vrsteList = useMemo(() => activityList.filter(r => r.kategorijaId===katId).map(r => ({id:r.id,naziv:r.naziv || ""})),[activityList,katId]);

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
    setPocetak(null);
    setKraj(null);
    setLokacija("");
    setKatId("");
    setVrstaId("");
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

  const fltClan = useMemo(
    () =>
      (clanovi || [])
        .filter(
          (c) =>
            (c.ime + " " + c.prezime).toLowerCase().includes(qClan.toLowerCase()) ||
            (c.uloga || "").toLowerCase().includes(qClan.toLowerCase())
        )
        .sort((a, b) => (a.prezime || "").localeCompare(b.prezime || "", "hr")),
    [clanovi, qClan]
  );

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
  const editingEvent = editId ? (dogadaji || []).find(d => d.id === editId) : null;

  const saveEvent = async () => {
    if (!requiredOk || !orgId || saving) return;
    if (kraj && pocetak && kraj < pocetak) {
      setFormError("Kraj događaja ne može biti prije početka.");
      return;
    }
    const kategorijaNaziv = katId ? katNazivById(katId) ||
      (editingEvent?.aktivnostKategorijaId === katId ? editingEvent.aktivnostKategorijaNaziv || "" : "") : "";
    const aktivnostNaziv = vrstaId ? vrstaNazivById(vrstaId) ||
      (editingEvent?.aktivnostId === vrstaId ? editingEvent.aktivnostNaziv || editingEvent.tip || "" : "") : "";
    const payload = {
      naziv: naziv.trim(), pocetak: pocetak ? pocetak.toISOString() : "",
      kraj: kraj ? kraj.toISOString() : "", lokacija,
      aktivnostKategorijaId: katId || "", aktivnostKategorijaNaziv: kategorijaNaziv,
      aktivnostId: vrstaId || "", aktivnostNaziv, voditelj, opis,
      clanovi: selClanovi.slice(), vozila: selVozila.slice(), oprema: selOprema.slice(),
      // Zadrži evidentirana vremena za članove koji i dalje sudjeluju.
      clanSudjelovanje: (Array.isArray(editingEvent?.clanSudjelovanje) ? editingEvent.clanSudjelovanje : []).filter(r => selClanovi.includes(r.id)),
      tip: aktivnostNaziv || kategorijaNaziv || (editingEvent && !editingEvent.aktivnostKategorijaId && !editingEvent.aktivnostId && !katId && !vrstaId ? editingEvent.tip || "" : ""),
    };
    setSaving(true); setFormError("");
    try {
      if (editId) await DogadajiAPI.update(orgId, editId, payload);
      else {
        await DogadajiAPI.create(orgId, payload);
        setFilters({ query: "", year: "", month: "", category: "", sort: "newest" });
        setPage(1);
      }
      closeModal();
    } catch (e) {
      console.error(e);
      setFormError("Spremanje u bazu nije uspjelo. Pokušaj ponovno.");
    } finally { setSaving(false); }
  };

  const uredi = (id) => {
    const d = (dogadaji || []).find((x) => x.id === id);
    if (!d) return;
    setEditId(id);

    setNaziv(d.naziv || "");
    setPocetak(eventDate(d.pocetak));
    setKraj(eventDate(d.kraj));
    setLokacija(d.lokacija || "");
    setKatId(d.aktivnostKategorijaId || "");
    setVrstaId(d.aktivnostId || "");
    setVoditelj(d.voditelj || "");
    setOpis(d.opis || "");
    setSelVozila(d.vozila || []);
    setSelOprema(d.oprema || []);

    setSelClanovi(memberIds(d));
    setFormError("");
    setShowForm(true);
    formTopRef.current?.scrollTo?.(0, 0);
  };

  const obrisi = async (id) => {
    if (!orgId) return;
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
    if (!showForm || saving) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeModal();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showForm, saving]);

  const allEvents = useMemo(() => Array.isArray(dogadaji) ? dogadaji : [], [dogadaji]);
  const filterLookups = useMemo(() => ({
    members: new Map((clanovi || []).map(c => [c.id, [c.ime,c.prezime,c.uloga].filter(Boolean).join(" ")])),
    vehicles: new Map((vozila || []).map(v => [v.id, [v.tip,v.model,v.registracija].filter(Boolean).join(" ")])),
    equipment: new Map(opremaList.map(o => [o.id,o.naziv])),
    categories: katList,
  }), [clanovi,vozila,opremaList,katList]);
  const filtered = useMemo(() => filterEvents(allEvents, {...filters,vehicleId:vehicleFilter}, filterLookups).filter(e=>!linkedEvent||e.id===linkedEvent),[allEvents,filters,filterLookups,vehicleFilter,linkedEvent]);
  const summary = useMemo(() => eventSummary(filtered),[filtered]);
  const years = useMemo(() => [...new Set(allEvents.map(e => eventDate(e.pocetak)?.getFullYear()).filter(Boolean))]
    .sort((a,b) => b-a),[allEvents]);
  const categories = useMemo(() => categoryOptions(allEvents,katList),[allEvents,katList]);
  const totalPages = Math.max(1,Math.ceil(filtered.length/pageSize));
  const currentPage = Math.min(page,totalPages);
  const visible = filtered.slice((currentPage-1)*pageSize,currentPage*pageSize);
  const hasFilters = !!(filters.query || filters.year || filters.month || filters.category || vehicleFilter || linkedEvent);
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
    setFilters({query:"",year:"",month:"",category:"",sort:"newest"});
    const next=new URLSearchParams(searchParams);next.delete("vozilo");next.delete("dogadaj");setSearchParams(next,{replace:true});
    setPage(1); setExpandedId(null);
  };
  const newEvent = () => { resetForm(); setShowForm(true); };
  useEffect(()=>{
    if(linkedEvent){setExpandedId(linkedEvent);setPage(1);}
  },[linkedEvent]);
  useEffect(()=>{
    if(!startNew)return;
    newEvent();
    const next=new URLSearchParams(searchParams);next.delete("novi");next.delete("dogadaj");next.delete("vozilo");setSearchParams(next,{replace:true});
  },[startNew]);

  /* === TIME EDITOR === */
  const openTimeEditor = (eventId) => {
    const ev = allEvents.find(e => e.id === eventId);
    if (!ev) return;
    setTimeEditEvent(ev);
    setTimeEditSelectedIds(memberIds(ev));
    setShowTimeEditor(true);
  };
  const closeTimeEditor = () => {
    setShowTimeEditor(false);
    setTimeEditEvent(null);
    setTimeEditSelectedIds([]);
  };

  /* === PDF IZVJEŠTAJ (ostaje isto kao tvoj) === */
  const generatePdf = async (evt) => {
    try {
      const mod = await import("jspdf");
      const jsPDF = mod.jsPDF || mod.default;
      const doc = new jsPDF({ unit: "pt", format: "a4" });

      const M = 40;
      let y = M;
      const addLine = (text, size = 11, bold = false) => {
        doc.setFont("helvetica", bold ? "bold" : "normal");
        doc.setFontSize(size);
        const lines = doc.splitTextToSize(text, 515);
        lines.forEach((ln) => {
          if (y > 780) {
            doc.addPage();
            y = M;
          }
          doc.text(ln, M, y);
          y += size + 6;
        });
      };
      const fmtDate = (iso) => {
        if (!iso) return "—";
        const d = typeof iso === "string" ? parseISO(iso) : iso;
        if (!isValid(d)) return "—";
        return format(d, "dd.MM.yyyy HH:mm", { locale: hr });
      };
      const mmToHHMM_local = (min) =>
        `${Math.floor((Number(min) || 0) / 60)}:${String((Number(min) || 0) % 60).padStart(2, "0")}`;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(18);
      doc.text(evt.naziv || "Događaj", M, y);
      y += 26;

      addLine(
        `Aktivnost: ${evt.aktivnostNaziv || evt.tip || "—"}${
          evt.aktivnostKategorijaNaziv ? ` (${evt.aktivnostKategorijaNaziv})` : ""
        }`,
        12,
        true
      );
      addLine(`Početak: ${fmtDate(evt.pocetak)}   Kraj: ${evt.kraj ? fmtDate(evt.kraj) : "—"}`);
      addLine(`Lokacija: ${evt.lokacija || "—"}`);
      if (evt.voditelj) addLine(`Voditelj / Izvjestitelj: ${evt.voditelj}`);
      if (evt.opis) {
        y += 4;
        addLine("Opis:", 12, true);
        addLine(evt.opis);
      }

      if (Array.isArray(evt.vozila) && evt.vozila.length) {
        y += 6;
        addLine("Vozila:", 12, true);
        evt.vozila.forEach((id) => {
          const v = (vozila || []).find((x) => x.id === id);
          const lbl = v ? `${v.model}${v.registracija ? ` (${v.registracija})` : ""}` : id;
          addLine(`• ${lbl}`);
        });
      }

      if (Array.isArray(evt.oprema) && evt.oprema.length) {
        y += 6;
        addLine("Oprema:", 12, true);
        evt.oprema.forEach((id) => {
          const o = (opremaList || []).find((x) => x.id === id);
          addLine(`• ${o ? o.naziv : id}`);
        });
      }

      y += 6;
      addLine("Članovi:", 12, true);
      const hasTimes = Array.isArray(evt.clanSudjelovanje) && evt.clanSudjelovanje.length > 0;
      if (hasTimes) {
        evt.clanSudjelovanje.forEach((r) => {
          const c = (clanovi || []).find((x) => x.id === r.id);
          const ime = c ? `${c.ime} ${c.prezime}${c.uloga ? ` (${c.uloga})` : ""}` : r.id;
          addLine(`• ${ime} — ${mmToHHMM_local(r.minutes)} h`);
        });
      } else if (Array.isArray(evt.clanovi) && evt.clanovi.length) {
        evt.clanovi.forEach((idOrObj) => {
          const id = typeof idOrObj === "object" ? idOrObj?.id : idOrObj;
          const c = (clanovi || []).find((x) => x.id === id);
          const ime = c ? `${c.ime} ${c.prezime}${c.uloga ? ` (${c.uloga})` : ""}` : (id || "");
          addLine(`• ${ime}`);
        });
      } else {
        addLine("—");
      }

      doc.save(`${(evt.naziv || "dogadaj").replace(/\s+/g, "_")}.pdf`);
      return;
    } catch (e) {
      alert("Izrada PDF izvještaja nije uspjela. Pokušaj ponovno.");
      console.error(e);
    }
  };

  return (
    <div className="ft-events">
      <header className="ev-page-header">
        <div><h2>Događaji</h2><p>Evidencija aktivnosti, sudionika i angažirane opreme</p></div>
        <button type="button" className="ev-primary" onClick={newEvent}>+ Dodaj događaj</button>
      </header>

      <section className="ev-stats" aria-label="Sažetak prikazanih događaja">
        <div className="ev-stat"><span className="ev-stat-label">Događaji</span><strong>{summary.events}</strong><span className="ev-stat-hint">{hasFilters ? "U odabranom prikazu" : "Ukupno u evidenciji"}</span></div>
        <div className="ev-stat"><span className="ev-stat-label">Sudjelovanja članova</span><strong>{summary.members}</strong><span className="ev-stat-hint">Ukupan broj sudjelovanja</span></div>
        <div className="ev-stat"><span className="ev-stat-label">Trajanje događaja</span><strong className="ev-stat-duration">{durationLabel(summary.minutes)}</strong><span className="ev-stat-hint">Događaji s početkom i krajem</span></div>
        <div className="ev-stat ev-stat-accent"><span className="ev-stat-label">Sati članova</span><strong className="ev-stat-duration">{durationLabel(summary.memberMinutes)}</strong><span className="ev-stat-hint">Evidentirano vrijeme članova</span></div>
      </section>

      <section className="ev-panel" aria-label="Popis događaja">
        <div className="ev-panel-header"><h3>Popis događaja</h3><span>{filtered.length} {hasFilters ? "od " + allEvents.length : ""} zapisa</span></div>
        <div className="ev-filters">
          <label className="ev-search"><span>Pretraga</span><input type="search" value={filters.query} onChange={e => updateFilter("query",e.target.value)} placeholder="Naziv, član, lokacija, vozilo…" /></label>
          <label><span>Godina</span><select value={filters.year} onChange={e => updateFilter("year",e.target.value)}><option value="">Sve godine</option>{years.map(y => <option key={y} value={String(y)}>{y}.</option>)}</select></label>
          <label><span>Mjesec</span><select value={filters.month} onChange={e => updateFilter("month",e.target.value)}><option value="">Svi mjeseci</option>{Array.from({length:12},(_,i) => <option key={i} value={String(i+1)}>{new Intl.DateTimeFormat("hr-HR",{month:"long"}).format(new Date(2026,i,1))}</option>)}</select></label>
          <label><span>Kategorija</span><select value={filters.category} onChange={e => updateFilter("category",e.target.value)}><option value="">Sve kategorije</option>{categories.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}</select></label>
          <label><span>Vozilo</span><select value={vehicleFilter} onChange={e=>setVehicleFilter(e.target.value)}><option value="">Sva vozila</option>{vehicleFilter && !(vozila || []).some(v=>v.id===vehicleFilter)&&<option value={vehicleFilter}>Vozilo iz poveznice</option>}{(vozila || []).map(v=><option key={v.id} value={v.id}>{[v.model,v.registracija].filter(Boolean).join(" · ") || v.tip || "Vozilo"}</option>)}</select></label>
          <label><span>Sortiranje</span><select value={filters.sort} onChange={e => updateFilter("sort",e.target.value)}><option value="newest">Najnoviji prvo</option><option value="oldest">Najstariji prvo</option><option value="name">Naziv A–Ž</option></select></label>
          {hasFilters && <button className="ev-quiet ev-reset" type="button" onClick={clearFilters}>Očisti filtre</button>}
        </div>

        {visible.length > 0 ? <>
          <div className="ev-list-head ev-row-grid" aria-hidden="true"><span>Događaj</span><span>Aktivnost</span><span>Datum / vrijeme</span><span>Lokacija</span><span>Članovi</span><span>Akcije</span></div>
          <div className="ev-list">
            {visible.map(d => (
              <EventRow key={d.id} d={d} fmt={fmt} expandedId={expandedId} setExpandedId={setExpandedId}
                uredi={uredi} obrisi={obrisi} openTimeEditor={openTimeEditor} onPrintPDF={generatePdf}
                clanovi={clanovi} vozila={vozila} oprema={opremaList} categories={katList}/>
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
          <button type="button" className={hasFilters ? "ev-quiet" : "ev-primary"} onClick={hasFilters ? clearFilters : newEvent}>{hasFilters ? "Očisti filtre" : "+ Dodaj događaj"}</button>
        </div>}
      </section>

      {/* MODAL: unos/uredi */}
      {showForm && (
        <div className="modal-overlay ev-overlay" onClick={() => { if (!saving) closeModal(); }}>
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
              <button type="button" className="ev-icon-button" aria-label="Zatvori" disabled={saving} onClick={closeModal}>×</button>
            </div>

            <div className="modal-body modal-scroll ev-modal-body">
              {/* Osnovno */}
              <section className="card ev-form-card">
                <div className="card-title">Osnovni podaci</div>
                <div className="grid-2">
                  <div className="form-col">
                    <label htmlFor="ev-name">Naziv događaja *</label>
                    <input id="ev-name" autoFocus required placeholder="npr. Redovna vježba" type="text" value={naziv} onChange={(e) => setNaziv(e.target.value)} />
                  </div>
                  <div className="form-col">
                    <label htmlFor="ev-location">Lokacija</label>
                    <input id="ev-location" placeholder="Mjesto događaja" type="text" value={lokacija} onChange={(e) => setLokacija(e.target.value)} />
                  </div>
                  <div className="form-col">
                    <label htmlFor="ev-start">Početak</label>
                    <DatePicker id="ev-start"
                      selected={pocetak}
                      onChange={(d) => setPocetak(d)}
                      showTimeSelect
                      timeFormat="HH:mm"
                      timeIntervals={15}
                      dateFormat="dd.MM.yyyy HH:mm"
                      placeholderText="Odaberi datum i vrijeme"
                      locale={hr}
                      className="input-like"
                    />
                  </div>
                  <div className="form-col">
                    <label htmlFor="ev-end">Kraj</label>
                    <DatePicker id="ev-end"
                      selected={kraj}
                      onChange={(d) => setKraj(d)}
                      showTimeSelect
                      timeFormat="HH:mm"
                      timeIntervals={15}
                      dateFormat="dd.MM.yyyy HH:mm"
                      placeholderText="Odaberi datum i vrijeme (opcija)"
                      locale={hr}
                      className="input-like"
                      minDate={pocetak || undefined}
                    />
                  </div>
                </div>
              </section>

              {/* Aktivnost */}
              <section className="card ev-form-card">
                <div className="card-title">Aktivnost</div>
                <div className="grid-2">
                  <div className="form-col">
                    <label htmlFor="ev-category">Kategorija aktivnosti</label>
                    <select id="ev-category" value={katId} onChange={(e) => { setKatId(e.target.value); setVrstaId(""); }}>
                      <option value="">— Odaberi kategoriju —</option>
                      {katId && !katList.some(k => k.id===katId) && <option value={katId}>{editingEvent?.aktivnostKategorijaNaziv || "Prethodna kategorija"}</option>}
                      {katList.map((k) => <option key={k.id} value={k.id}>{k.naziv}</option>)}
                    </select>
                  </div>
                  <div className="form-col">
                    <label htmlFor="ev-type">Vrsta</label>
                    <select id="ev-type" value={vrstaId} onChange={(e) => setVrstaId(e.target.value)} disabled={!katId}>
                      <option value="">{katId ? "— Odaberi vrstu —" : "Prvo odaberi kategoriju"}</option>
                      {vrstaId && !vrsteList.some(v => v.id===vrstaId) && <option value={vrstaId}>{editingEvent?.aktivnostNaziv || "Prethodna vrsta"}</option>}
                      {vrsteList.map((v) => <option key={v.id} value={v.id}>{v.naziv}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid-2">
                  <div className="form-col">
                    <label htmlFor="ev-lead">Voditelj / izvjestitelj</label>
                    <input id="ev-lead" type="text" value={voditelj} onChange={(e) => setVoditelj(e.target.value)} />
                  </div>
                  <div className="form-col">
                    <label htmlFor="ev-description">Opis</label>
                    <textarea id="ev-description" value={opis} onChange={(e) => setOpis(e.target.value)} />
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

                <div className="chips-grid">
                  {fltClan.map((c) => {
                    const selected = selClanovi.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={`chip ${selected ? "is-selected" : ""}`}
                        onClick={() => toggleSelMember(c.id)}
                        aria-pressed={selected}
                        title={c.uloga ? `${c.ime} ${c.prezime} (${c.uloga})` : `${c.ime} ${c.prezime}`}
                      >
                        {c.ime} {c.prezime}
                        {c.uloga ? <span className="chip-sub"> · {c.uloga}</span> : null}
                      </button>
                    );
                  })}
                  {fltClan.length === 0 && (
                    <div className="picker-empty" style={{ width: "100%" }}>
                      Nema rezultata.
                    </div>
                  )}
                </div>

                <div style={{ marginTop: 6, fontSize: 12, color: "#666" }}>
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
            </div>

            {formError && <p className="ev-form-error" role="alert">{formError}</p>}
            <div className="modal-footer ev-modal-footer">
              <button type="button" className="ev-quiet" onClick={closeModal} disabled={saving}>Odustani</button>
              <button type="button" className="ev-primary" onClick={saveEvent} disabled={!requiredOk || saving}>{saving ? "Spremanje…" : editId ? "Spremi izmjene" : "Spremi događaj"}</button>
            </div>
          </div>
        </div>
      )}

      {/* TIME EDITOR */}
      {showTimeEditor && (
        <TimeEditor
          event={timeEditEvent}
          selectedIds={timeEditSelectedIds}
          onClose={closeTimeEditor}
          onSave={async (updated) => {
            try {
              await DogadajiAPI.update(orgId, updated.id, {
                clanSudjelovanje: updated.clanSudjelovanje || [],
                clanovi: updated.clanovi || [],
              });
              closeTimeEditor();
            } catch (e) {
              throw e;
            }
          }}
          clanovi={clanovi}
        />
      )}
    </div>
  );
}

function EventRow({
  d, fmt, expandedId, setExpandedId, uredi, obrisi, openTimeEditor, onPrintPDF,
  clanovi, vozila, oprema, categories
}) {
  const {orgId}=useParams();
  const connectedTrips=(vozila||[]).flatMap(v=>(Array.isArray(v.operativniIzlasci)?v.operativniIzlasci:[]).filter(t=>t.eventId===d.id).map(t=>({v,t})));
  const expanded = expandedId === d.id;
  const activity = d.aktivnostNaziv || d.tip || "Bez vrste";
  const category = categoryName(d,categories);
  const start = eventDate(d.pocetak);
  const duration = eventDuration(d);
  const members = memberIds(d);
  const timeMap = new Map((Array.isArray(d.clanSudjelovanje) ? d.clanSudjelovanje : []).map(r => [r.id,r.minutes]));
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
        <div className="ev-event-name"><button type="button" className="ev-title-button" onClick={toggle} aria-expanded={expanded}>{d.naziv || "Događaj bez naziva"}</button>{d.voditelj && <small>{d.voditelj}</small>}</div>
        <div className="ev-activity"><span className={"ev-activity-badge ev-tone-"+activityTone(d)}>{activity}</span>{category !== activity && <small>{category}</small>}</div>
        <div className="ev-date">{start ? <><strong>{format(start,"dd.MM.yyyy.")}</strong><small>{format(start,"HH:mm")}{d.kraj ? " · " + durationLabel(duration) : ""}</small></> : <span className="ev-muted">Bez datuma</span>}</div>
        <div className="ev-location"><span className="ev-mobile-label">Lokacija</span><span>{d.lokacija || "—"}</span></div>
        <div className="ev-participants"><span className="ev-mobile-label">Članovi</span><strong>{members.length}</strong>{memberMinutes(d)>0 && <small>{durationLabel(memberMinutes(d))}</small>}</div>
        <div className="ev-row-actions">
          <button type="button" className="ev-quiet ev-detail-toggle" aria-expanded={expanded} onClick={toggle}>{expanded ? "Sakrij ↑" : "Detalji ↓"}</button>
          <button type="button" className="ev-quiet" onClick={() => uredi(d.id)}>Uredi</button>
        </div>
      </div>
      {expanded && <div className="ev-details">
        <div className="ev-details-grid">
          <section className="ev-detail-card ev-detail-description"><h4>Opis događaja</h4><p>{d.opis || "Nema opisa."}</p></section>
          <section className="ev-detail-card"><h4>Vremenski raspon</h4><dl><div><dt>Početak</dt><dd>{fmt(d.pocetak)}</dd></div><div><dt>Kraj</dt><dd>{fmt(d.kraj)}</dd></div><div><dt>Voditelj / izvjestitelj</dt><dd>{d.voditelj || "—"}</dd></div></dl></section>
          <section className="ev-detail-card ev-detail-members"><h4>Sudionici <span>{members.length}</span></h4>{members.length ? <div className="ev-member-tags">{members.map(id => <span className="ev-person-tag" key={id}><span>{clanName(id)}</span>{timeMap.has(id) && <b>{durationLabel(timeMap.get(id))}</b>}</span>)}</div> : <p>Nema odabranih članova.</p>}</section>
          <section className="ev-detail-card"><h4>Vozila <span>{vehicleNames.length}</span></h4>{vehicleNames.length ? <div className="ev-tags">{vehicleNames.map((name,i) => <span key={i}>{name}</span>)}</div> : <p>Nema odabranih vozila.</p>}</section>
          {connectedTrips.length>0&&<section className="ev-detail-card"><h4>Povezani izlasci vozila <span>{connectedTrips.length}</span></h4><div className="ev-tags">{connectedTrips.map(({v,t})=><Link key={v.id+":"+t.id} to={`/app/${encodeURIComponent(orgId)}/vozila?vozilo=${encodeURIComponent(v.id)}&dogadaj=${encodeURIComponent(d.id)}&operativa=history`}>{v.oznaka||v.model} · {formatLocalDateTime(t.izlazak)} · {t.povratak?"Vraćeno":"Na terenu"}</Link>)}</div></section>}
          <section className="ev-detail-card"><h4>Oprema <span>{equipmentNames.length}</span></h4>{equipmentNames.length ? <div className="ev-tags">{equipmentNames.map((name,i) => <span key={i}>{name}</span>)}</div> : <p>Nema odabrane opreme.</p>}</section>
        </div>
        <div className="ev-detail-footer">
          <button type="button" className="ev-quiet" onClick={() => openTimeEditor(d.id)}>Vrijeme članova</button>
          <button type="button" className="ev-quiet" onClick={() => onPrintPDF(d)}>Izvještaj (PDF)</button>
          <button type="button" className="ev-delete" onClick={() => obrisi(d.id)}>Obriši događaj</button>
        </div>
      </div>}
    </article>
  );
}

/* TimeEditor: unos ostaje tekst dok korisnik ne završi vrijednost. */
function TimeEditor({ event, selectedIds, onClose, onSave, clanovi }) {
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error,setError] = useState("");
  const initial = useMemo(() => {
    const recorded = new Map((Array.isArray(event?.clanSudjelovanje) ? event.clanSudjelovanje : []).map(r => [r.id,Number(r.minutes)||0]));
    return Object.fromEntries((selectedIds || []).map(id => [id, recorded.get(id) > 0 ? formatMinutes(recorded.get(id)) : ""]));
  }, [event,selectedIds]);
  const [values,setValues] = useState(initial);
  useEffect(() => setValues(initial),[initial]);
  useEffect(() => {
    if (busy) return;
    const escape = e => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown",escape);
    return () => window.removeEventListener("keydown",escape);
  },[busy,onClose]);
  const list = useMemo(() => (selectedIds || []).map(id => (clanovi || []).find(c => c.id===id) || {id,ime:"Član nije u evidenciji",prezime:"",uloga:""})
    .filter(c => foldText([c.ime,c.prezime,c.uloga].join(" ")).includes(foldText(query)))
    .sort((a,b) => String(a.prezime || "").localeCompare(String(b.prezime || ""),"hr")), [selectedIds,clanovi,query]);
  const totalEvt = eventDuration(event || {});
  const totalMembers = Object.values(values).reduce((sum,value) => sum+(parseMemberTime(value) ?? 0),0);
  const change = (id,val) => {setValues(prev => ({...prev,[id]:val}));setError("");};
  const setForVisible = () => {
    setValues(prev => ({...prev,...Object.fromEntries(list.map(c => [c.id,formatMinutes(totalEvt)]))}));
    setError("");
  };
  const submit = async () => {
    const invalid = Object.entries(values).find(([,v]) => parseMemberTime(v) === null);
    if (invalid) {
      setError("Vrijeme upiši kao sate i minute (npr. 1:30) ili kao broj minuta (npr. 90).");
      return;
    }
    const arr = (selectedIds || []).map(id => ({id,minutes:parseMemberTime(values[id]) ?? 0})).filter(r => r.minutes>0);
    setBusy(true);setError("");
    try { await onSave({...event,clanSudjelovanje:arr,clanovi:[...(selectedIds || [])]}); }
    catch (err) { console.error(err);setError("Spremanje vremena nije uspjelo. Pokušaj ponovno."); }
    finally { setBusy(false); }
  };
  return (
    <div className="modal-overlay ev-overlay" onClick={() => {if(!busy) onClose();}}>
      <div className="modal ev-modal ev-time-modal" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="ev-time-title">
        <div className="modal-header ev-modal-header">
          <div><h3 id="ev-time-title">Vrijeme članova</h3><p>{event?.naziv || "Događaj"}</p></div>
          <button type="button" className="ev-icon-button" aria-label="Zatvori" disabled={busy} onClick={onClose}>×</button>
        </div>
        <div className="modal-body modal-scroll ev-modal-body">
          <div className="ev-time-summary">
            <div><span>Trajanje događaja</span><strong>{durationLabel(totalEvt)}</strong></div>
            <div><span>Ukupno vrijeme članova</span><strong>{durationLabel(totalMembers)}</strong></div>
          </div>
          <div className="ev-time-toolbar">
            <input type="search" aria-label="Pretraži članove" placeholder="Pretraži članove…" value={query} onChange={e => setQuery(e.target.value)}/>
            {totalEvt > 0 && list.length > 0 && <button type="button" className="ev-quiet" onClick={setForVisible} disabled={busy}>Svim prikazanima: {formatMinutes(totalEvt)}</button>}
          </div>
          <p className="ev-time-hint">Upiši vrijeme kao 1:30 ili 90 minuta.</p>
          <div className="ev-time-members">
            {list.map(c => {
              const raw = values[c.id] ?? "", invalid = parseMemberTime(raw) === null;
              return <div className="ev-time-row" key={c.id}>
                <div><strong>{c.ime} {c.prezime}</strong>{c.uloga && <small>{c.uloga}</small>}</div>
                <div className="ev-time-actions">
                  <input aria-label={"Vrijeme: "+c.ime+" "+c.prezime} aria-invalid={invalid} value={raw}
                    placeholder="0:00" disabled={busy} onChange={e => change(c.id,e.target.value)}
                    onBlur={() => { const val=parseMemberTime(raw); if(val!==null && raw.trim()) change(c.id,formatMinutes(val)); }}/>
                  <button type="button" className="ev-quiet" disabled={busy || !totalEvt} onClick={() => change(c.id,formatMinutes(totalEvt))}>= Trajanje</button>
                  <button type="button" className="ev-quiet" disabled={busy} onClick={() => change(c.id,"")}>0:00</button>
                </div>
              </div>;
            })}
            {!list.length && <div className="ev-time-empty">{selectedIds?.length ? "Nema članova koji odgovaraju pretrazi." : "Nema odabranih članova. Uredi događaj i dodaj sudionike."}</div>}
          </div>
        </div>
        {error && <p className="ev-form-error" role="alert">{error}</p>}
        <div className="modal-footer ev-modal-footer">
          <button type="button" className="ev-quiet" disabled={busy} onClick={onClose}>Odustani</button>
          <button type="button" className="ev-primary" disabled={busy || !selectedIds?.length} onClick={submit}>{busy ? "Spremanje…" : "Spremi vremena"}</button>
        </div>
      </div>
    </div>
  );
}

function formatMinutes(min) {
  const m = Math.max(0, Number(min) || 0);
  const h = Math.floor(m / 60);
  const r = m % 60;
  return `${h}:${String(r).padStart(2, "0")}`;
}