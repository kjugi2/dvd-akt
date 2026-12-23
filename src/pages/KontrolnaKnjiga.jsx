import {mayDelete} from "./permissionsUtils";
import {useState,useMemo,useRef,useEffect} from "react";
import {Link,useSearchParams} from "react-router-dom";
import useActiveOrg from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import {normalizeCalendarDate,formatCalendarDate} from "./calendarDates";
import {saveControlEquipment,removeControlEquipment,saveControlEntry,removeControlEntry} from "../services/evidencije";
import {BookModal,Field,Section,Stats,Badge,Empty,MemberSelect,VehicleSelect,EquipmentSelect} from "../components/BookUI";
import {
  CONTROL_CATEGORIES,WORK_TYPES,inventoryNumber,normalizeInv,matchInventory,matchByNumber,stockRows,sameAsset,displayedControl,
  controlStats,durationLabel,memberName,vehicleName,idLabel,rowSearch,sourceLabel,csvDownload,
} from "./evidencijaUtils";
import "./Evidencije.css";
import {ClockTimePicker} from "../components/EventDateTimePicker";
import {OperationalSection} from "../components/OperationalUI";

const NAMES=["kontrolnaKnjiga","inventar","clanovi","vozila","skladiste"];
const defaultEntry=(entry,equip)=>({
  naziv:entry?.naziv||"Probni rad",datumYMD:normalizeCalendarDate(entry?.datumYMD)||normalizeCalendarDate(new Date()),
  vrijemeOd:entry?.vrijemeOd||"",vrijemeDo:entry?.vrijemeDo||"",opis:entry?.opis||"",dodanoGorivo:entry?.dodanoGorivo||"",
  clanId:entry?.clanId||"",voziloId:entry?.voziloId||(!entry?equip.voziloId||"":""),
  stanje:entry?.stanje||"",prijaviKvar:false,
});
function EquipmentEditor({record,initialAsset,initialManual,assets,vehicles,controls,stock,close,save,busy,error}){
  const [form,setForm]=useState(()=>({
    source:record?.inventarId||initialAsset?"inventory":"manual",
    inventarId:record?.inventarId||initialAsset?.id||"",inv:inventoryNumber(record)||inventoryNumber(initialManual),
    naziv:record?.naziv||initialManual?.naziv||"",kategorija:record?.kategorija||initialAsset?.kategorija||"",
    voziloId:record?.voziloId||"",lokacija:record?.lokacija||"",
  }));
  const change=(key,value)=>setForm(prev=>({...prev,[key]:value}));
  const choose=id=>{const a=assets.find(r=>r.id===id);setForm(prev=>({...prev,source:"inventory",inventarId:id,kategorija:a?.kategorija||prev.kategorija}));};
  const match=form.source==="manual"?matchInventory(assets,form.inv):null;
  const manualMatch=form.source==="manual"?matchByNumber(stock,form.inv):null;
  const selected=assets.find(a=>a.id===form.inventarId);
  const number=form.source==="inventory"?inventoryNumber(selected):form.inv;
  const duplicate=controls.find(r=>r.id!==record?.id&&sameAsset(r,form.source==="inventory"?form.inventarId:"",number));
  const cats=[...new Set([...CONTROL_CATEGORIES,...assets.map(a=>a.kategorija).filter(Boolean),...controls.map(a=>a.kategorija).filter(Boolean)])];
  return <BookModal title={record?"Uredi opremu":"Dodaj opremu u kontrolnu knjigu"} description="Odaberi postojeću inventarsku stavku ili evidentiraj opremu koja još nije u inventuri." close={close} busy={busy} disableSave={!!duplicate||!!match} error={error} submit={e=>{e.preventDefault();if(!duplicate&&!match)save(form);}} saveLabel={record?"Spremi izmjene":"Dodaj opremu"}>
    <Section title="Izvor opreme">
      <div className="bk-segments">{[["inventory","Iz inventure"],["manual","Ručni unos"]].map(([key,label])=><button type="button" className={form.source===key?"bk-selected":"bk-quiet"} key={key} onClick={()=>change("source",key)} disabled={busy}>{label}</button>)}</div>
      {form.source==="inventory"?<EquipmentSelect items={assets.filter(a=>a.status!=="Rashodovano"||a.id===form.inventarId)} value={form.inventarId} onChange={choose} vehicles={vehicles} disabled={busy}/>:<div className="bk-fields">
        <Field label="Inventarni broj" required><input required value={form.inv} onChange={e=>change("inv",e.target.value)} placeholder="Npr. MP010" disabled={busy}/></Field>
        <Field label="Naziv opreme" required><input required value={form.naziv} onChange={e=>change("naziv",e.target.value)} disabled={busy}/></Field>
        <Field label="Vozilo"><VehicleSelect vehicles={vehicles} value={form.voziloId} onChange={v=>change("voziloId",v)} disabled={busy}/></Field>
        <Field label="Lokacija"><input value={form.lokacija} onChange={e=>change("lokacija",e.target.value)} disabled={busy||!!form.voziloId}/></Field>
      </div>}
      {match&&<div className="bk-warning"><strong>Inventarni broj već postoji</strong><span>{inventoryNumber(match)} — {match.naziv}. Koristi postojeći zapis kako ne bi nastao duplikat.</span><button type="button" className="bk-quiet" onClick={()=>choose(match.id)} disabled={busy}>Poveži s inventurom</button></div>}
      {manualMatch&&!match&&<div className="bk-picker-preview"><strong>Postoji u ručnoj zalihi zaduženja</strong><span>{manualMatch.naziv}. Kontrolna knjiga može se povezati s istim inventarnim brojem.</span><button type="button" className="bk-quiet" onClick={()=>change("naziv",manualMatch.naziv)} disabled={busy}>Preuzmi naziv</button></div>}
      {duplicate&&<div className="bk-warning"><strong>Kontrolna knjiga već postoji</strong><span>{duplicate.naziv}. Otvori postojeću knjigu umjesto ponovnog dodavanja.</span></div>}
      <Field label="Kategorija kontrolne knjige" required><input required list="bk-control-categories" value={form.kategorija} onChange={e=>change("kategorija",e.target.value)} disabled={busy}/><datalist id="bk-control-categories">{cats.map(c=><option key={c} value={c}/>)}</datalist></Field>
    </Section>
  </BookModal>;
}
function EntryEditor({equip,entry,initialType,initialMember,members,vehicles,close,save,busy,error}){
  const [form,setForm]=useState(()=>({...defaultEntry(entry,equip),...(!entry&&initialType?{naziv:initialType}:{}),...(!entry&&initialMember?{clanId:initialMember}:{})}));
  const [activeClock,setActiveClock]=useState("");
  const change=(key,value)=>setForm(prev=>({...prev,[key]:value,...(key==="stanje"?{prijaviKvar:!entry&&["Neispravno","Za servis"].includes(value)}:{})}));
  return <BookModal title={entry?"Uredi zapis rada":"Novi zapis rada"} description={equip.inv+" · "+equip.naziv} close={close} busy={busy} error={error} submit={e=>{e.preventDefault();if(!activeClock)save(form);}} disableSave={!!activeClock} saveLabel="Spremi zapis">
    <Section title="Rad opreme"><div className="bk-fields">
      <Field label="Vrsta rada" required><select required value={form.naziv} onChange={e=>change("naziv",e.target.value)} disabled={busy}>{[...new Set([...WORK_TYPES,form.naziv])].map(t=><option key={t}>{t}</option>)}</select></Field>
      <Field label="Datum" required><input type="date" required value={form.datumYMD} onChange={e=>change("datumYMD",e.target.value)} disabled={busy}/></Field>
      {[["vrijemeOd","Vrijeme od"],["vrijemeDo","Vrijeme do"]].map(([key,label])=><ClockTimePicker key={key} id={"control-"+key} label={label} value={form[key]} onChange={value=>change(key,value)}
        open={activeClock===key} blocked={!!activeClock&&activeClock!==key} disabled={busy}
        onOpen={()=>setActiveClock(key)} onClose={()=>setActiveClock("")}/>)}
      {activeClock&&<p className="bk-help bk-wide" role="status">Potvrdi ili odustani od odabira vremena prije spremanja.</p>}
      <Field label="Član koji je koristio opremu" required><MemberSelect members={members} value={form.clanId} onChange={v=>change("clanId",v)} required={!entry?.korisnik||!!entry?.clanId} legacy={entry?.korisnik} disabled={busy}/></Field>
      <Field label="Vozilo"><VehicleSelect vehicles={vehicles} value={form.voziloId} onChange={v=>change("voziloId",v)} disabled={busy}/></Field>
      <Field label="Dodano gorivo (L)"><input inputMode="decimal" value={form.dodanoGorivo} onChange={e=>change("dodanoGorivo",e.target.value)} placeholder="Npr. 0,5" disabled={busy}/></Field>
      <Field label="Stanje nakon rada"><select value={form.stanje} onChange={e=>change("stanje",e.target.value)} disabled={busy}><option value="">Nije evidentirano</option>{["Ispravno","Za servis","Neispravno",...([form.stanje].filter(t=>t&&!["Ispravno","Za servis","Neispravno"].includes(t)))].map(t=><option key={t}>{t}</option>)}</select></Field>
      <Field label="Opis / napomena" wide><textarea rows={3} value={form.opis} onChange={e=>change("opis",e.target.value)} disabled={busy} required={form.prijaviKvar}/></Field>
      {!entry&&["Neispravno","Za servis"].includes(form.stanje)&&<label className="bk-field bk-wide op-check"><input type="checkbox" checked={form.prijaviKvar} onChange={e=>change("prijaviKvar",e.target.checked)} disabled={busy}/><span>Prijavi kvar u operativnom stanju i onemogući nova zaduženja.</span></label>}
    </div></Section>
  </BookModal>;
}
function Workspace({orgId,uid}){
  const session=useActiveOrg(),canDelete=mayDelete(session,"kontrolnaKnjiga");
  const {data,ready,error:loadError}=useBookData(orgId,NAMES);
  const {kontrolnaKnjiga:controls,inventar:assets,clanovi:members,vozila:vehicles}=data;
  const stock=useMemo(()=>stockRows(data.skladiste),[data.skladiste]);
  const [params,setParams]=useSearchParams();
  const linkedId=params.get("oprema")||"",linkedMember=params.get("clan")||"",linkedVehicle=params.get("vozilo")||"";
  const [q,setQ]=useState(""),[category,setCategory]=useState(""),[source,setSource]=useState("");
  const [expanded,setExpanded]=useState({}),[modal,setModal]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
  const busyRef=useRef(false);
  const rows=useMemo(()=>controls.map(r=>displayedControl(r,assets,vehicles,stock)),[controls,assets,vehicles,stock]);
  const filtered=rows.filter(r=>(!linkedId||r.inventarId===linkedId||r.skladisteId===linkedId||normalizeInv(r.inv)===normalizeInv(linkedId))&&(!category||r.kategorija===category)&&(!source||((source==="inventory")===Boolean(r.inventarId)))&&
    (!linkedMember||(r.unosi||[]).some(e=>e.clanId===linkedMember))&&(!linkedVehicle||r.voziloId===linkedVehicle||(r.unosi||[]).some(e=>e.voziloId===linkedVehicle))&&rowSearch(q,[r.naziv,r.inv,r.kategorija,r.lokacija,...(r.unosi||[]).flatMap(e=>[e.naziv,e.korisnik,e.opis])])).sort((a,b)=>(a.inv||a.naziv).localeCompare(b.inv||b.naziv,"hr",{numeric:true}));
  const stats=controlStats(filtered.map(r=>({...r,unosi:(r.unosi||[]).filter(e=>(!linkedMember||e.clanId===linkedMember)&&(!linkedVehicle||r.voziloId===linkedVehicle||e.voziloId===linkedVehicle))})));
  const clear=()=>{setQ("");setCategory("");setSource("");setParams({}, {replace:true});};
  const linkFilter=(key,value)=>{const next=new URLSearchParams(params);if(value)next.set(key,value);else next.delete(key);setParams(next,{replace:true});};
  const open=(value)=>{setError("");setModal(value);};
  const close=()=>{if(!busyRef.current){setError("");setModal(null);}};
  async function perform(action,closeModal=true){
    if(busyRef.current)return;
    busyRef.current=true;setBusy(true);setError("");
    try{await action();if(closeModal)setModal(null);}
    catch(e){setError(e?.message||"Spremanje nije uspjelo.");}
    finally{busyRef.current=false;setBusy(false);}
  }
  const csv=()=>csvDownload("kontrolna-knjiga.csv",filtered.flatMap(r=>(r.unosi||[]).filter(e=>!linkedMember||e.clanId===linkedMember).map(e=>({"Inventarni broj":r.inv,Oprema:r.naziv,Kategorija:r.kategorija,Vrsta:e.naziv,Datum:e.datumYMD,Od:e.vrijemeOd,Do:e.vrijemeDo,Trajanje:e.trajanje,Gorivo:e.dodanoGorivo,Član:e.korisnik,Vozilo:e.voziloNaziv,Opis:e.opis,Stanje:e.stanje}))));
  const initialAsset=linkedId?assets.find(a=>a.id===linkedId||normalizeInv(a.inv)===normalizeInv(linkedId)):null;
  const initialManual=linkedId?stock.find(a=>a.id===linkedId||normalizeInv(inventoryNumber(a))===normalizeInv(linkedId)):null;
  useEffect(()=>{
    const type=params.get("rad");
    if(!ready||!type||busyRef.current)return;
    const existing=rows.find(r=>r.id===linkedId||r.inventarId===linkedId||r.skladisteId===linkedId||normalizeInv(r.inv)===normalizeInv(linkedId));
    if(!WORK_TYPES.includes(type)||!linkedId||(!existing&&!initialAsset&&!initialManual))setError("Odabrana oprema ili vrsta rada nije dostupna.");
    else if(existing?.inv)open({type:"entry",equip:existing,initialType:type});
    else if(initialAsset||initialManual){
      const source=initialAsset||initialManual;
      open({type:"entry",equip:{inv:inventoryNumber(source),naziv:source.naziv,voziloId:source.voziloId||""},initialType:type,equipmentTarget:{module:initialAsset?"inventar":"skladiste",id:source.id}});
    }else setError("Oprema nema inventarni broj.");
    const next=new URLSearchParams(params);next.delete("rad");setParams(next,{replace:true});
  },[params,ready]);
  return <div className="ft-books">
    <header className="bk-header"><div><h2>Kontrolna knjiga opreme</h2><p>Evidencija rada, pregleda, održavanja i korištenja opreme.</p></div><button className="bk-primary" disabled={!ready||busy} onClick={()=>open({type:"equipment",initialAsset,initialManual})}>+ Dodaj opremu</button></header>
    <OperationalSection orgId={orgId} scope="equipment" linkedId={linkedId}/>
    <Stats stats={[{label:"Oprema",value:stats.equipment,hint:"U prikazu"},{label:"Zapisi rada",value:stats.entries,hint:"Evidentirani unosi"},{label:"Trajanje rada",value:durationLabel(stats.minutes),tone:"neutral"},{label:"Dodano gorivo",value:stats.fuel.toLocaleString("hr-HR",{maximumFractionDigits:2})+" L",tone:"neutral"}]}/>
    {loadError&&<div className="bk-error" role="alert">{loadError}</div>}{error&&!modal&&<div className="bk-error" role="alert">{error}</div>}
    <section className="bk-panel"><header className="bk-panel-header"><h3>Oprema u kontrolnoj knjizi</h3><span>{filtered.length} od {rows.length}</span><button className="bk-quiet" disabled={!ready||!stats.entries} onClick={csv}>Izvoz CSV</button></header>
      <div className="bk-filters">
        <Field label="Pretraži"><input type="search" value={q} onChange={e=>setQ(e.target.value)} placeholder="Inv. broj, naziv, član…"/></Field>
        <Field label="Kategorija"><select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Sve kategorije</option>{[...new Set(rows.map(r=>r.kategorija).filter(Boolean))].sort().map(c=><option key={c}>{c}</option>)}</select></Field>
        <Field label="Izvor"><select value={source} onChange={e=>setSource(e.target.value)}><option value="">Sva oprema</option><option value="inventory">Inventura</option><option value="manual">Ručni unos</option></select></Field>
        <Field label="Član"><select value={linkedMember} onChange={e=>linkFilter("clan",e.target.value)}><option value="">Svi članovi</option>{members.map(c=><option key={c.id} value={c.id}>{memberName(c)}</option>)}</select></Field>
        <Field label="Vozilo"><select value={linkedVehicle} onChange={e=>linkFilter("vozilo",e.target.value)}><option value="">Sva vozila</option>{vehicles.map(v=><option key={v.id} value={v.id}>{vehicleName(v)}</option>)}</select></Field>
        {(q||category||source||linkedId||linkedMember||linkedVehicle)&&<button className="bk-quiet" onClick={clear}>Očisti filtre</button>}
      </div>
      {linkedId&&<div className="bk-link-filter">Prikaz opreme: {initialAsset?inventoryNumber(initialAsset)+" · "+initialAsset.naziv:linkedId}</div>}
      {!ready&&!loadError?<Empty title="Učitavanje evidencije…"/>:!filtered.length?<Empty title={linkedId?"Nema kontrolne knjige za ovu opremu":rows.length?"Nema rezultata":"Još nema opreme"} action={<button className="bk-quiet" disabled={!ready||busy} onClick={()=>linkedId||!rows.length?open({type:"equipment",initialAsset,initialManual}):clear()}>{linkedId||!rows.length?"Dodaj opremu":"Očisti filtre"}</button>}/>:<div className="bk-records">
        {filtered.map(r=>{
          const allEntries=Array.isArray(r.unosi)?r.unosi:[];
          const entries=allEntries.filter(e=>(!linkedMember||e.clanId===linkedMember)&&(!linkedVehicle||r.voziloId===linkedVehicle||e.voziloId===linkedVehicle)).slice().sort((a,b)=>String(b.datumYMD||"").localeCompare(String(a.datumYMD||"")));
          const isOpen=expanded[r.id]??!!linkedId;
          return <article className="bk-record" key={r.id}>
            <div className="bk-record-head"><div className="bk-record-title"><div className="bk-tags"><Badge tone={r.inventarId?"blue":"neutral"}>{sourceLabel(r)}</Badge><Badge tone={r.inv?"neutral":"warning"}>{r.inv||"Nedostaje inv. broj"}</Badge></div><h3>{r.naziv}</h3><p>{[r.kategorija,r.lokacija].filter(Boolean).join(" · ")}</p></div><div className="bk-record-meta"><strong>{allEntries.length}</strong><span>zapisa rada</span></div><div className="bk-actions"><button className="bk-primary" disabled={!ready||busy||!r.inv} title={!r.inv?"Uredi opremu i upiši inventarni broj":undefined} onClick={()=>open({type:"entry",equip:r})}>+ Zapis rada</button><button className="bk-quiet" disabled={busy||!ready} onClick={()=>open({type:"equipment",record:r})}>Uredi</button><button className="bk-quiet" aria-expanded={isOpen} onClick={()=>setExpanded(old=>({...old,[r.id]:!isOpen}))}>{isOpen?"Sakrij zapise":"Prikaži zapise"}</button></div></div>
            {isOpen&&<div className="bk-record-body">
              {entries.length?<div className="bk-table-scroll"><table className="bk-table"><thead><tr>{["Vrsta rada","Datum","Vrijeme","Trajanje","Gorivo","Član","Vozilo","Stanje","Opis","Akcije"].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>{entries.map(e=><tr key={e.id}>
              <td data-label="Vrsta rada"><strong>{e.naziv||"—"}</strong></td><td data-label="Datum">{formatCalendarDate(e.datumYMD)}</td><td data-label="Vrijeme">{e.vrijemeOd&&e.vrijemeDo?e.vrijemeOd+" – "+e.vrijemeDo:"—"}</td><td data-label="Trajanje">{e.trajanje||"—"}</td><td data-label="Gorivo">{e.dodanoGorivo!==""&&e.dodanoGorivo!=null?e.dodanoGorivo+" L":"—"}</td><td data-label="Član">{idLabel(members,e.clanId,memberName,e.korisnik||"—")}</td><td data-label="Vozilo">{idLabel(vehicles,e.voziloId,vehicleName,e.voziloNaziv||"—")}</td><td data-label="Stanje">{e.stanje||"—"}</td><td data-label="Opis">{e.opis||"—"}</td><td data-label="Akcije"><div className="bk-actions"><button className="bk-quiet" disabled={busy||!ready} onClick={()=>open({type:"entry",equip:r,entry:e})}>Uredi</button><button className="bk-danger" disabled={!canDelete||busy||!ready} onClick={()=>{if(window.confirm("Obrisati pogrešno uneseni zapis rada?"))perform(()=>removeControlEntry(orgId,r.id,e.id),false);}}>Obriši</button></div></td>
              </tr>)}</tbody></table></div>:<Empty title="Nema zapisa rada"/>}
              <footer className="bk-record-footer">{r.inv&&<Link className="bk-link" to={`/app/${orgId}/knjiga-zaduzenja?oprema=${encodeURIComponent(r.inventarId||r.skladisteId||r.inv)}`}>Zaduženja ove opreme ›</Link>}{r.inventarId&&<Link className="bk-link" to={`/app/${orgId}/inventura?oprema=${encodeURIComponent(r.inventarId)}`}>Otvori inventuru ›</Link>}{!allEntries.length&&<button className="bk-danger" disabled={!canDelete||busy||!ready} onClick={()=>{if(window.confirm("Ukloniti praznu kontrolnu knjigu? Inventar se ne briše."))perform(()=>removeControlEquipment(orgId,r.id),false);}}>Ukloni knjigu</button>}</footer>
            </div>}
          </article>;
        })}
      </div>}
    </section>
    {modal?.type==="equipment"&&<EquipmentEditor record={modal.record} initialAsset={modal.initialAsset} initialManual={modal.initialManual} controls={controls} stock={stock} assets={assets} vehicles={vehicles} close={close} busy={busy} error={error} save={form=>perform(()=>saveControlEquipment(orgId,form,modal.record?.id))}/>}
    {modal?.type==="entry"&&<EntryEditor equip={modal.equip} entry={modal.entry} initialType={modal.initialType} initialMember={session.clanId} members={members} vehicles={vehicles} close={close} busy={busy} error={error} save={form=>perform(()=>saveControlEntry(orgId,modal.equip.id,form,modal.entry?.id,uid,modal.equipmentTarget))}/>}
  </div>;
}
export default function KontrolnaKnjiga(){
  const {orgId,loading,user}=useActiveOrg();
  if(loading||!orgId)return <p>Učitavanje DVD-a…</p>;
  return <Workspace key={orgId} orgId={orgId} uid={user?.uid}/>;
}
