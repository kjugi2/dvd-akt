import {isCommander} from "./interventionLockUtils";
import FilterDisclosure from "../components/FilterDisclosure";
import { useState, useMemo, useEffect, useRef } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ClanoviAPI } from "../services/db";
import {
  filterMembers, memberForm, memberPayload, memberRequiredOk, memberOptions,
  memberSummary, medicalStatus, formatMemberDate, normalizeSpecialties,
  MEDICAL_FILTERS, MEDICAL_WARNING_DAYS, isYouthMember, MEMBER_ROLES, DUTY_OPTIONS, SPECIALTY_OPTIONS, specialtyIcon, hasChoice, toggleChoice, displayMemberRole,
} from "./clanoviUtils";
import MemberImport from "../components/MemberImport";
import "./Clanovi.css";
import useActiveOrg from "../hooks/useActiveOrg";
import {mayEdit,mayDelete,mayView,mayViewYouth} from "./permissionsUtils";

const emptyFilters = { search: "", role: "", rank: "", medical: "", group:"" };
const PAGE_SIZE = 25;
const valueOrDash = (value) => value || "—";

function MemberField({ label, name, form, setForm, required = false, ...props }) {
  return (
    <label className="cm-field">
      <span>{label}{required && <span className="cm-required"> *</span>}</span>
      <input {...props} name={name} value={form[name]}
        onChange={(event) => setForm((previous) => ({ ...previous, [name]: event.target.value }))}
        required={required} />
    </label>
  );
}

function MemberEditor({ member, members, onClose, onSave, medicalEditable,commanderEditable,initialRole="" }) {
  const [form, setForm] = useState(() => {const draft=memberForm(member || {uloga:initialRole});return {...draft,uloga:MEMBER_ROLES.includes(draft.uloga)?draft.uloga:""};});
  const [specialty, setSpecialty] = useState("");
  const [dutiesText,setDutiesText]=useState(()=>normalizeSpecialties([...normalizeSpecialties(member?.duznosti),...(!MEMBER_ROLES.includes(displayMemberRole(member?.uloga))&&DUTY_OPTIONS.includes(member?.uloga)?[member.uloga]:[])]).join(", "));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useRef(null);
  const savingRef = useRef(false);
  const options = useMemo(() => ({
    ranks: memberOptions(members, "cin"),
    specialties: normalizeSpecialties(members.flatMap((item) => normalizeSpecialties(item.specijalnosti))),
  }), [members]);

  useEffect(() => {
    const previousFocus = document.activeElement;
    dialogRef.current?.querySelector("input[name=ime]")?.focus();
    const onKey = (event) => {
      if (event.key === "Escape" && !savingRef.current) onClose();
      if (event.key === "Tab") {
        const elements = [...(dialogRef.current?.querySelectorAll("button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex='0']") || [])];
        const first = elements[0], last = elements[elements.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [onClose]);

  const addSpecialty = () => {
    setForm((previous) => ({ ...previous, specijalnosti: normalizeSpecialties([...previous.specijalnosti, specialty]) }));
    setSpecialty("");
  };
  const submit = async (event) => {
    event.preventDefault();
    if (savingRef.current || !memberRequiredOk(form)) return;
    savingRef.current = true;
    setSaving(true);
    setError("");
    try {
      const payload=memberPayload({...form,duznosti:normalizeSpecialties(dutiesText)}, specialty, member || {});
      if(!commanderEditable&&isCommander(payload)!==isCommander(member))throw Error("Samo administrator može dodijeliti ili ukloniti dužnost zapovjednika.");
      if(!medicalEditable){delete payload.lijecnicki;delete payload.lijecnickiDatum;}
      await onSave(payload);
    } catch (e) {
      setError((e?.message==="Datum isteka liječničkog ne može biti prije obavljenog pregleda."||e?.message?.startsWith("Samo administrator"))?e.message:"Spremanje nije uspjelo. Provjeri vezu i pokušaj ponovno.");
      savingRef.current = false;
      setSaving(false);
    }
  };
  const common = { form, setForm, disabled: saving };
  return (
    <div className="cm-overlay" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !savingRef.current) onClose();
    }}>
      <form className="cm-modal" role="dialog" aria-modal="true" aria-labelledby="cm-modal-title"
        ref={dialogRef} onSubmit={submit}>
        <header className="cm-modal-header">
          <div>
            <h3 id="cm-modal-title">{member ? "Uredi člana" : "Dodaj člana"}</h3>
            <p>Obavezna su samo polja označena zvjezdicom.</p>
          </div>
          <button type="button" className="cm-quiet cm-close" aria-label="Zatvori obrazac" disabled={saving} onClick={onClose}>×</button>
        </header>
        <div className="cm-modal-body">
          <section className="cm-form-section">
            <h4>Osnovni podaci</h4>
            <div className="cm-field-grid">
              <MemberField {...common} label="Ime" name="ime" required autoComplete="given-name" />
              <MemberField {...common} label="Prezime" name="prezime" required autoComplete="family-name" />
              <label className="cm-field"><span>Vrsta članstva <span className="cm-required">*</span></span><select name="uloga" required disabled={saving} value={form.uloga} onChange={e=>setForm(prev=>({...prev,uloga:e.target.value}))}><option value="">Odaberi vrstu članstva</option>{MEMBER_ROLES.map(role=><option key={role}>{role}</option>)}</select>{member?.uloga&&!MEMBER_ROLES.includes(displayMemberRole(member.uloga))&&<small className="cm-help">Dosadašnja uloga: {member.uloga}. Odaberi vrstu članstva; dužnosti se vode zasebno.</small>}</label>
              <MemberField {...common} label="Čin" name="cin" list="cm-ranks" placeholder="Upiši ili odaberi čin" />
              <datalist id="cm-ranks">{options.ranks.map((rank) => <option key={rank} value={rank} />)}</datalist>
              <MemberField {...common} label="Ime roditelja" name="imeRoditelja" />
              <label className="cm-field"><span>Dodatne dužnosti (odvoji zarezom)</span><input value={dutiesText} disabled={saving} onChange={e=>setDutiesText(e.target.value)} placeholder="Upiši dužnosti ili ih odaberi ispod"/></label>
            </div>
            <div className="cm-choice-list" role="group" aria-label="Odabir dužnosti">{DUTY_OPTIONS.map(duty=><button type="button" className={"cm-choice"+(hasChoice(dutiesText,duty)?" is-selected":"")} aria-pressed={hasChoice(dutiesText,duty)} key={duty} disabled={saving||(!commanderEditable&&duty==="Zapovjednik")} title={!commanderEditable&&duty==="Zapovjednik"?"Samo administrator":undefined} onClick={()=>setDutiesText(prev=>toggleChoice(prev,duty).join(", "))}>{hasChoice(dutiesText,duty)?"✓ ":""}{duty}</button>)}</div>
          </section>
          <section className="cm-form-section">
            <h4>Kontakt i osobni podaci</h4>
            <div className="cm-field-grid">
              <MemberField {...common} label="Broj telefona" name="telefon" type="tel" autoComplete="tel" placeholder="+385…" />
              <MemberField {...common} label="E-mail" name="email" type="email" autoComplete="email" />
              <MemberField {...common} label="Adresa" name="adresa" autoComplete="street-address" />
              <MemberField {...common} label="Datum rođenja" name="datumRodenja" type="date" />
              <MemberField {...common} label="OIB" name="oib" inputMode="numeric" autoComplete="off" placeholder="OIB člana" />
            </div>
          </section>
          <section className="cm-form-section">
            <h4>Specijalnosti</h4>
            <div className="cm-choice-list" role="group" aria-label="Odabir specijalnosti">{SPECIALTY_OPTIONS.map(({label,icon})=><button type="button" className={"cm-choice"+(hasChoice(form.specijalnosti,label)?" is-selected":"")} aria-pressed={hasChoice(form.specijalnosti,label)} key={label} disabled={saving} onClick={()=>setForm(prev=>({...prev,specijalnosti:toggleChoice(prev.specijalnosti,label)}))}><span aria-hidden="true">{icon}</span> {label}</button>)}</div>
            <label className="cm-field">
              <span>Dodaj specijalnost</span>
              <div className="cm-specialty-input">
                <input value={specialty} disabled={saving} list="cm-specialties" placeholder="Upiši jednu ili više specijalnosti" onChange={(event) => setSpecialty(event.target.value)}
                  onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addSpecialty(); } }} />
                <button type="button" className="cm-quiet" onClick={addSpecialty} disabled={saving || !specialty.trim()}>Dodaj</button>
              </div>
              <datalist id="cm-specialties">{options.specialties.map((name) => <option key={name} value={name} />)}</datalist>
            </label>
            {!!form.specijalnosti.length && <div className="cm-specialties">
              {form.specijalnosti.map((item) => (
                <span className="cm-chip" key={item}><span aria-hidden="true">{specialtyIcon(item)}</span> {item}
                  <button type="button" aria-label={`Ukloni specijalnost ${item}`} disabled={saving} onClick={() => setForm((previous) => ({ ...previous, specijalnosti: previous.specijalnosti.filter((name) => name !== item) }))}>×</button>
                </span>
              ))}
            </div>}
            <p className="cm-help">Možeš dodati više specijalnosti, odvojenih zarezom.</p>
          </section>
          <section className="cm-form-section">
            <h4>Liječnički pregled</h4>
            <div className="cm-field-grid cm-medical-field">
              <MemberField {...common} label="Obavljen pregled" name="lijecnickiDatum" type="date" disabled={saving||!medicalEditable} />
              <MemberField {...common} label="Vrijedi do" name="lijecnicki" type="date" disabled={saving||!medicalEditable} />
              {form.lijecnicki && <div className="cm-medical-preview">
                <MedicalBadge value={form.lijecnicki} />
              </div>}
            </div>
            <p className="cm-help">Unesi datum isteka valjanosti liječničkog pregleda, ne datum obavljenog pregleda.</p>
            {member?.lijecnicki && !form.lijecnicki && !memberForm(member).lijecnicki && <p className="cm-help">Postojeći datum nije u prepoznatljivom formatu. Za ispravak odaberi datum.</p>}
          </section>
          {error && <div className="cm-error" role="alert">{error}</div>}
        </div>
        <footer className="cm-modal-footer">
          <button type="button" className="cm-quiet" disabled={saving} onClick={onClose}>Odustani</button>
          <button type="submit" className="cm-primary" disabled={saving || !memberRequiredOk(form)}>{saving ? "Spremanje…" : member ? "Spremi izmjene" : "Dodaj člana"}</button>
        </footer>
      </form>
    </div>
  );
}

function MedicalBadge({ value, today }) {
  const status = medicalStatus(value, today);
  return <span className={`cm-status cm-status-${status.code}`}><i className={`cm-lamp cm-lamp-${status.code}`} aria-hidden="true" />{status.label}</span>;
}

function ProfileField({label,children,wide=false}){
  return <div className={"cm-profile-field"+(wide?" cm-profile-wide":"")}><dt>{label}</dt><dd>{children||"—"}</dd></div>;
}

function MemberProfile({member,close,today,orgId}){
  const session=useActiveOrg();
  const dialog=useRef(null);
  const title=[member.ime,member.prezime].filter(Boolean).join(" ")||"Član";
  const duties=normalizeSpecialties(member.duznosti),specialties=normalizeSpecialties(member.specijalnosti);
  const initials=[member.ime,member.prezime].map(n=>String(n||"").trim().charAt(0)).join("").toLocaleUpperCase("hr")||"Č";
  useEffect(()=>{
    const el=dialog.current,previous=document.activeElement;
    if(!el)return;
    el.showModal();
    el.querySelector("button")?.focus();
    return()=>{if(el.open)el.close();if(previous?.isConnected)previous.focus();};
  },[]);
  return <dialog ref={dialog} className="cm-modal cm-profile" aria-labelledby="cm-profile-title" onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===e.currentTarget)close();}}>
    <div className="cm-profile-shell">
      <header className="cm-modal-header cm-profile-header">
        <div className="cm-profile-identity"><span className="cm-avatar" aria-hidden="true">{initials}</span><div><h3 id="cm-profile-title">{title}</h3><span className="cm-role">{displayMemberRole(member.uloga)||"Vrsta članstva nije upisana"}</span></div></div>
        <button type="button" className="cm-quiet cm-close" aria-label="Zatvori pregled" onClick={close}>×</button>
      </header>
      <div className="cm-modal-body cm-profile-body">
        <section className="cm-form-section">
          <h4>Članstvo i dužnosti</h4>
          <dl className="cm-profile-grid">
            <ProfileField label="Vrsta članstva">{displayMemberRole(member.uloga)}</ProfileField>
            <ProfileField label="Čin">{member.cin}</ProfileField>
            <ProfileField label="Dužnosti" wide>{duties.length?<div className="cm-specialties">{duties.map(d=><span key={d} className="cm-duty">{d}</span>)}</div>:"—"}</ProfileField>
            <ProfileField label="Specijalnosti" wide>{specialties.length?<div className="cm-specialties">{specialties.map(d=><span key={d} className="cm-chip"><span aria-hidden="true">{specialtyIcon(d)}</span> {d}</span>)}</div>:"—"}</ProfileField>
          </dl>
        </section>
        <section className="cm-form-section">
          <h4>Osobni i kontakt podaci</h4>
          <dl className="cm-profile-grid">
            <ProfileField label="Ime">{member.ime}</ProfileField>
            <ProfileField label="Prezime">{member.prezime}</ProfileField>
            <ProfileField label="Datum rođenja">{formatMemberDate(member.datumRodenja)}</ProfileField>
            <ProfileField label="Ime roditelja">{member.imeRoditelja}</ProfileField>
            <ProfileField label="OIB">{member.oib}</ProfileField>
            <ProfileField label="Telefon">{member.telefon}</ProfileField>
            <ProfileField label="E-mail" wide>{member.email}</ProfileField>
            <ProfileField label="Adresa" wide>{member.adresa}</ProfileField>
          </dl>
        </section>
        <section className="cm-form-section">
          <div className="cm-profile-section-title"><h4>Liječnički pregled</h4><MedicalBadge value={member.lijecnicki} today={today}/></div>
          <dl className="cm-profile-grid">
            <ProfileField label="Obavljen pregled">{formatMemberDate(member.lijecnickiDatum)}</ProfileField>
            <ProfileField label="Vrijedi do">{formatMemberDate(member.lijecnicki)}</ProfileField>
          </dl>
        </section>
        <section className="cm-form-section"><h4>Povezane evidencije</h4><div className="cm-profile-links">{mayView(session,"osobnaOprema")&&<Link className="cm-book-link" to={`/app/${orgId}/osobna-oprema?clan=${encodeURIComponent(member.id)}`}>Osobni karton zaštitne opreme</Link>}
          {mayView(session,"zaduzenja")&&<Link className="cm-book-link" to={`/app/${orgId}/knjiga-zaduzenja?clan=${encodeURIComponent(member.id)}`}>Zadužena oprema</Link>}
          {mayView(session,"posudbe")&&<Link className="cm-book-link" to={`/app/${orgId}/posudbe?clan=${encodeURIComponent(member.id)}`}>Posuđena oprema</Link>}
          <Link className="cm-book-link" to={`/app/${orgId}/kontrolna-knjiga?clan=${encodeURIComponent(member.id)}`}>Zapisi rada opreme</Link>
          <Link className="cm-book-link" to={`/app/${orgId}/vozila?clan=${encodeURIComponent(member.id)}&operativa=history`}>Izlasci i kvarovi vozila</Link>
          <Link className="cm-book-link" to={`/app/${orgId}/inventura?clan=${encodeURIComponent(member.id)}&operativa=history`}>Prijave kvarova i popravci</Link>
        </div></section>
      </div>
      <footer className="cm-modal-footer"><button type="button" className="cm-quiet" onClick={close}>Zatvori</button></footer>
    </div>
  </dialog>;
}

function MedicalEditor({member,close,orgId}){
  const [form,setForm]=useState(()=>memberForm(member)),[busy,setBusy]=useState(false),[error,setError]=useState("");
  async function save(e){
    e.preventDefault();if(busy)return;
    if(form.lijecnickiDatum&&form.lijecnicki&&form.lijecnickiDatum>form.lijecnicki){setError("Datum isteka ne može biti prije pregleda.");return;}
    setBusy(true);setError("");
    try{await ClanoviAPI.update(orgId,member.id,{lijecnicki:form.lijecnicki,lijecnickiDatum:form.lijecnickiDatum});close();}
    catch{setError("Spremanje liječničkog nije uspjelo.");setBusy(false);}
  }
  return <div className="cm-overlay"><form className="cm-modal" role="dialog" aria-modal="true" aria-label="Uredi liječnički pregled" onSubmit={save}><header className="cm-modal-header"><div><h3>Liječnički pregled</h3><p>{member.ime} {member.prezime}</p></div><button type="button" className="cm-quiet" onClick={close} disabled={busy}>×</button></header><div className="cm-form-body"><div className="cm-field-grid"><MemberField label="Obavljen pregled" name="lijecnickiDatum" form={form} setForm={setForm} type="date" disabled={busy}/><MemberField label="Vrijedi do" name="lijecnicki" form={form} setForm={setForm} type="date" disabled={busy}/></div>{error&&<div role="alert" className="cm-error">{error}</div>}</div><footer className="cm-modal-footer"><button type="button" className="cm-quiet" disabled={busy} onClick={close}>Odustani</button><button type="submit" className="cm-primary" disabled={busy}>Spremi liječnički</button></footer></form></div>;
}

function MemberList({ orgId }) {
  const session=useActiveOrg(),canEdit=mayEdit(session,"clanovi"),canDelete=mayDelete(session,"clanovi"),canMedical=mayEdit(session,"lijecnicki");
  const [medicalMember,setMedicalMember]=useState(null);
  const [params,setParams]=useSearchParams();
  const linkedMember=params.get("clan")||"";
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState(emptyFilters);
  const [page, setPage] = useState(1);
  const [sort,setSort]=useState("name");
  const [showDetails,setShowDetails]=useState(false);
  const [editor, setEditor] = useState(null);
  const [profileId,setProfileId]=useState("");
  const profile=members.find(m=>m.id===profileId);
  const [showImport,setShowImport]=useState(false);
  const [importNotice,setImportNotice]=useState("");
  const closeImport=useMemo(()=>()=>setShowImport(false),[]);
  const [deleting, setDeleting] = useState("");
  const deleteRef = useRef(false);
  const closeEditor = useMemo(() => () => setEditor(null), []);

  useEffect(() => {
    if (!orgId) return;
    let active = true;
    let unsubscribe;
    // Jednokratno učitavanje prikazuje i eventualnu pogrešku pristupa.
    ClanoviAPI.listOnce(orgId).then(async (items) => {
      if (!active) return;
      setMembers(items);
      setLoading(false);
      unsubscribe = await ClanoviAPI.subscribe(orgId, (items) => {
        if (active) { setMembers(items); setLoading(false); setError(""); }
      });
      if (!active) unsubscribe?.();
    }).catch(() => {
      if (active) { setLoading(false); setError("Nije moguće učitati članove. Osvježi stranicu i provjeri pristup."); }
    });
    return () => { active = false; unsubscribe?.(); };
  }, [orgId]);

  useEffect(()=>{
    if(params.get("novi")!=="podmladak"||!canEdit||loading)return;
    setEditor({member:null,initialRole:"Podmladak"});
    const next=new URLSearchParams(params);next.delete("novi");setParams(next,{replace:true});
  },[params,canEdit,loading]);
  const today = new Date();
  const summary = memberSummary(members, today);
  const roles = useMemo(() => [...new Set([...memberOptions(members, "uloga"),...memberOptions(members,"duznosti")])].sort((a,b)=>a.localeCompare(b,"hr")), [members]);
  const ranks = useMemo(() => memberOptions(members, "cin"), [members]);
  const filtered = filterMembers(members, {...filters,sort}, today).filter(c=>!linkedMember||c.id===linkedMember);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const activePage = Math.min(page, pages);
  const visible = filtered.slice((activePage - 1) * PAGE_SIZE, activePage * PAGE_SIZE);
  const setFilter = (key, value) => { setFilters((previous) => ({ ...previous, [key]: value })); setPage(1); };
  const clearFilters = () => { setFilters(emptyFilters); setPage(1); const next=new URLSearchParams(params);next.delete("clan");setParams(next,{replace:true}); };

  const save = async (payload) => {
    if (editor?.member?.id) await ClanoviAPI.update(orgId, editor.member.id, payload);
    else await ClanoviAPI.create(orgId, payload);
    closeEditor();
  };
  const remove = async (member) => {
    if (deleteRef.current || !window.confirm(`Obrisati člana ${member.ime} ${member.prezime} iz evidencije? Ova radnja nije povratna.`)) return;
    deleteRef.current = true;
    setDeleting(member.id);
    setError("");
    try { await ClanoviAPI.remove(orgId, member.id); }
    catch { setError("Brisanje nije uspjelo. Pokušaj ponovno."); }
    finally { setDeleting(""); deleteRef.current = false; }
  };

  const stats = [
    { label: "Ukupno članova", value: summary.total, code: "", hint: members.filter(isYouthMember).length+" podmladak / mladež" },
    { label: "Istječe uskoro", value: summary.soon, code: "soon", hint: `Unutar ${MEDICAL_WARNING_DAYS} dana` },
    { label: "Istekao liječnički", value: summary.expired, code: "expired", hint: "Potreban novi pregled" },
    { label: "Bez datuma", value: summary.missing, code: "missing", hint: "Nije upisan istek" },
  ];

  return (
    <div className="ft-members">
      <header className="cm-page-header">
        <div>
          <h2>Članovi</h2>
          <p>Evidencija članstva, činova, specijalnosti i liječničkih pregleda.</p>
        </div>
        <div className="cm-header-actions">{mayViewYouth(session)&&<Link className="cm-book-link" to={`/app/${orgId}/podmladak`}>Djeca / podmladak ›</Link>}{canEdit&&canMedical&&<button className="cm-quiet" disabled={loading||!orgId} onClick={()=>{setImportNotice("");setShowImport(true);}}>Masovni unos</button>}{canEdit&&<button className="cm-primary" disabled={loading || !orgId} onClick={() => setEditor({ member: null })}>+ Dodaj člana</button>}</div>
      </header>

      <div className="cm-stats">
        {stats.map((stat) => (
          <button type="button" key={stat.label} className={`cm-stat cm-stat-${stat.code || "total"}${filters.medical === stat.code ? " cm-stat-active" : ""}`}
            onClick={() => { setFilters({ ...emptyFilters, medical: stat.code }); setPage(1); }} aria-pressed={filters.medical === stat.code}>
            <span className="cm-stat-label"><i aria-hidden="true"/>{stat.label}</span>
            <strong>{loading ? "—" : stat.value}</strong>
            <span className="cm-stat-hint">{stat.hint}</span>
          </button>
        ))}
      </div>

      {error && <div className="cm-error" role="alert">{error}</div>}
      {importNotice&&<div className="cm-success" role="status">{importNotice}</div>}
      <section className="cm-panel">
        <div className="cm-panel-header">
          <div className="cm-panel-heading"><h3>Popis članova</h3><span>{loading ? "Učitavanje…" : `${filtered.length} od ${members.length}`}</span></div><div className="cm-list-controls"><label className="cm-sort"><span>Sortiraj</span><select aria-label="Sortiraj članove" value={sort} onChange={e=>{setSort(e.target.value);setPage(1);}}><option value="name">Ime A–Ž</option><option value="surname">Prezime A–Ž</option></select></label><button type="button" className="cm-quiet cm-details-toggle" aria-pressed={showDetails} onClick={()=>setShowDetails(v=>!v)}>{showDetails?"Sakrij dodatne podatke":"Prikaži dodatne podatke"}</button></div>
        </div>
<FilterDisclosure active={[...Object.values(filters),linkedMember].filter(Boolean).length} onClear={clearFilters}>
        <div className="cm-filters">
          <label className="cm-search"><span>Pretraži</span><input type="search" value={filters.search} placeholder="Ime, prezime, telefon, specijalnost…" onChange={(event) => setFilter("search", event.target.value)} /></label>
          <label><span>Skupina</span><select value={filters.group} onChange={e=>setFilter("group",e.target.value)}><option value="">Svi članovi</option><option value="operational">Operativni</option><option value="nonoperational">Neoperativni</option><option value="youth">Podmladak / mladež</option></select></label>
          <label><span>Članstvo / dužnost</span><select value={filters.role} onChange={(event) => setFilter("role", event.target.value)}><option value="">Sve uloge</option>{roles.map((role) => <option key={role}>{role}</option>)}</select></label>
          <label><span>Čin</span><select value={filters.rank} onChange={(event) => setFilter("rank", event.target.value)}><option value="">Svi činovi</option>{ranks.map((rank) => <option key={rank}>{rank}</option>)}</select></label>
          <label><span>Liječnički</span><select value={filters.medical} onChange={(event) => setFilter("medical", event.target.value)}><option value="">Svi statusi</option>{MEDICAL_FILTERS.map(([code, label]) => <option key={code} value={code}>{label}</option>)}</select></label>
        </div>
</FilterDisclosure>
        {loading ? <div className="cm-empty" role="status">Učitavanje članova…</div>
          : !visible.length ? <div className="cm-empty">
            <strong>{members.length ? "Nema rezultata pretrage" : "Još nema članova"}</strong>
            <p>{members.length ? "Promijeni kriterije pretrage ili očisti filtre." : "Dodaj prvog člana u evidenciju društva."}</p>
            <button className="cm-quiet" disabled={!members.length&&!canEdit} onClick={members.length ? clearFilters : () => setEditor({ member: null })}>{members.length ? "Očisti filtre" : "Dodaj člana"}</button>
          </div>
          : <>
            <div className="cm-table-wrap" tabIndex={0} role="region" aria-label="Popis članova s vodoravnim pomicanjem">
              <table className={"cm-table "+(showDetails?"cm-table-expanded":"cm-table-compact")}>
                <thead><tr>{["Ime", "Prezime", "Uloga / dužnosti", "Datum rođenja", "OIB", "Valjanost liječničkog", ...(showDetails?["Čin","Telefon","E-mail","Specijalnosti","Ime roditelja"]:[]), "Akcije"].map((label) => <th key={label} scope="col">{label}</th>)}</tr></thead>
                <tbody>
                  {visible.map((member) => {
                    const specialties = normalizeSpecialties(member.specijalnosti);
                    return <tr key={member.id}>
                      <td data-label="Ime" className="cm-name"><button type="button" className="cm-name-link" onClick={()=>setProfileId(member.id)} aria-label={`Pregled člana ${member.ime||""} ${member.prezime||""}`}>{valueOrDash(member.ime)}</button></td>
                      <td data-label="Prezime" className="cm-name"><button type="button" className="cm-name-link" onClick={()=>setProfileId(member.id)} aria-label={`Pregled člana ${member.ime||""} ${member.prezime||""}`}>{valueOrDash(member.prezime)}</button></td>
                      <td data-label="Članstvo / dužnosti" className="cm-role-cell"><div className="cm-role-stack">{member.uloga ? <span className="cm-role">{displayMemberRole(member.uloga)}</span> : "—"}{normalizeSpecialties(member.duznosti).map(d=><span className="cm-duty" key={d}>{d}</span>)}{!showDetails&&specialties.length>0&&<div className="cm-specialty-symbols">{specialties.map(item=><span key={item} title={item} aria-label={item}>{specialtyIcon(item)}</span>)}</div>}</div></td>
                      <td data-label="Datum rođenja" className="cm-nowrap">{formatMemberDate(member.datumRodenja)}</td>
                      <td data-label="OIB" className="cm-nowrap">{valueOrDash(member.oib)}</td>
                      <td data-label="Liječnički" className="cm-medical-cell">
                        <MedicalBadge value={member.lijecnicki} today={today} />
                        <span className="cm-date">{formatMemberDate(member.lijecnicki)}</span>
                        {showDetails&&member.lijecnickiDatum&&<small className="cm-exam-date">Obavljen: {formatMemberDate(member.lijecnickiDatum)}</small>}
                      </td>
                      {showDetails&&<>
                        <td data-label="Čin">{valueOrDash(member.cin)}</td>
                        <td data-label="Telefon" className="cm-nowrap">{valueOrDash(member.telefon)}</td>
                        <td data-label="E-mail" className="cm-email">{valueOrDash(member.email)}</td>
                        <td data-label="Specijalnosti" className="cm-extra-specialties"><div className="cm-specialties">{specialties.length ? specialties.map((item) => <span className="cm-chip" key={item}><span aria-hidden="true">{specialtyIcon(item)}</span> {item}</span>) : "—"}</div></td>
                        <td data-label="Ime roditelja">{valueOrDash(member.imeRoditelja)}</td>
                      </>}
                      <td data-label="Akcije" className="cm-actions-cell"><div className="cm-actions">
                        {mayView(session,"zaduzenja")&&<Link className="cm-book-link" to={`/app/${orgId}/knjiga-zaduzenja?clan=${encodeURIComponent(member.id)}`}>Zaduženja</Link>}
                        {mayView(session,"posudbe")&&<Link className="cm-book-link" to={`/app/${orgId}/posudbe?clan=${encodeURIComponent(member.id)}`}>Posudbe</Link>}
                        {canEdit&&<button className="cm-quiet" onClick={() => setEditor({ member })} disabled={!!deleting}>Uredi</button>}{canMedical&&!canEdit&&<button className="cm-quiet" onClick={()=>setMedicalMember(member)}>Liječnički</button>}
                        {canDelete&&(!isCommander(member)||session.role==="admin"||session.role==="superadmin")&&<button className="cm-danger" onClick={() => remove(member)} disabled={!!deleting}>{deleting === member.id ? "Brisanje…" : "Obriši"}</button>}
                      </div></td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
            <div className="cm-table-legend"><span><i className="cm-lamp cm-lamp-valid"/>Važeći</span><span><i className="cm-lamp cm-lamp-soon"/>Istječe u 30 dana</span><span><i className="cm-lamp cm-lamp-expired"/>Istekao</span><span><i className="cm-lamp cm-lamp-missing"/>Bez datuma</span></div>
            <footer className="cm-pagination">
              <span>Prikaz {(activePage - 1) * PAGE_SIZE + 1}–{Math.min(activePage * PAGE_SIZE, filtered.length)} od {filtered.length} članova</span>
              {pages > 1 && <div><button className="cm-quiet" disabled={activePage <= 1} onClick={() => setPage(activePage - 1)}>Prethodna</button><span>{activePage} / {pages}</span><button className="cm-quiet" disabled={activePage >= pages} onClick={() => setPage(activePage + 1)}>Sljedeća</button></div>}
            </footer>
          </>}
      </section>
      {showImport&&<MemberImport orgId={orgId} members={members} onClose={closeImport} onSuccess={(added,skipped,medical)=>{setShowImport(false);clearFilters();setImportNotice((medical?"Ažurirano liječničkih pregleda: ":"Dodano članova: ")+added+". Preskočeno: "+skipped+".");}}/>}
      {profile&&<MemberProfile key={profile.id} member={profile} orgId={orgId} today={today} close={()=>setProfileId("")}/>}
      {medicalMember&&canMedical&&<MedicalEditor member={medicalMember} orgId={orgId} close={()=>setMedicalMember(null)}/>}{editor&&canEdit&&<MemberEditor member={editor.member} members={members} onClose={closeEditor} onSave={save} medicalEditable={canMedical} commanderEditable={session.role==="admin"||session.role==="superadmin"} initialRole={editor.initialRole}/>}
    </div>
  );
}

export default function Clanovi() {
  const { orgId } = useParams();
  return <MemberList key={orgId} orgId={orgId} />;
}
