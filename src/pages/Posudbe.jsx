import {useEffect,useMemo,useRef,useState} from "react";
import {useSearchParams} from "react-router-dom";
import useActiveOrg from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import {mayEdit,mayDelete,fullPage} from "./permissionsUtils";
import {BookModal,Field,Section,Stats,Badge,Empty,MemberSelect,EquipmentSelect} from "../components/BookUI";
import {saveTemporaryLoan,returnTemporaryLoan,removeTemporaryLoan} from "../services/evidencije";
import {allReservations,equipmentCatalog,stockRows,loanDisplay,loanTarget,loanQuantity,qtyLabel,activeLoan,temporaryLoanStatus,rowSearch,normalizeInv,csvDownload} from "./evidencijaUtils";
import {normalizeCalendarDate,formatCalendarDate} from "./calendarDates";
import "./Evidencije.css";
import "./Posudbe.css";

const NAMES=["posudbe","zaduzenja","inventar","skladiste","clanovi","vozila","kontrolnaKnjiga"];
const today=()=>normalizeCalendarDate(new Date());
const blank=(item=null)=>({key:Math.random().toString(36).slice(2),source:item?.source||"inventory",itemId:item?.id||"",kolicina:1,napomena:"",oznaka:""});
function Editor({record,initial,catalog,members,vehicles,busy,error,close,save,initialMember}){
  const [form,setForm]=useState(()=>({
    target:record?.primateljVrsta||"member",clanId:record?.clanId||initialMember||"",primateljNaziv:record?.primateljNaziv||"",kontakt:record?.kontakt||"",
    datumYMD:record?.datumYMD||today(),planiraniPovrat:record?.planiraniPovrat||"",
    rows:record?[{...blank(),source:record.inventarId?"inventory":"manual",itemId:record.inventarId||record.artikalId,kolicina:loanQuantity(record),napomena:record.napomena||"",oznaka:record.oznaka||""}]:[blank(initial)],
  }));
  const change=(key,value)=>setForm(f=>({...f,[key]:value}));
  const changeRow=(key,values)=>setForm(f=>({...f,rows:f.rows.map(r=>r.key===key?{...r,...values}:r)}));
  return <BookModal title={record?"Uredi posudbu":"Posudi opremu"} description="Privremeno izdavanje s dogovorenim datumom povrata." close={close} busy={busy} error={error} wide submit={e=>{e.preventDefault();save(form);}} saveLabel="Spremi posudbu">
    <Section title="Primatelj i rok povrata">
      <div className="bk-segments">{[["member","Član DVD-a"],["external","Drugi DVD / vanjska osoba"]].map(([key,label])=><button type="button" className={form.target===key?"bk-selected":"bk-quiet"} key={key} onClick={()=>change("target",key)} disabled={busy}>{label}</button>)}</div>
      <div className="bk-fields">
        {form.target==="member"?<Field label="Član" required><MemberSelect members={members} value={form.clanId} onChange={v=>change("clanId",v)} required disabled={busy}/></Field>:<Field label="Naziv DVD-a ili ime osobe" required><input required value={form.primateljNaziv} onChange={e=>change("primateljNaziv",e.target.value)} disabled={busy}/></Field>}
        <Field label="Kontakt (neobavezno)"><input value={form.kontakt} onChange={e=>change("kontakt",e.target.value)} disabled={busy}/></Field>
        <Field label="Datum posudbe" required><input type="date" required value={form.datumYMD} onChange={e=>change("datumYMD",e.target.value)} disabled={busy}/></Field>
        <Field label="Predviđeni povrat" required><input type="date" required min={form.datumYMD} value={form.planiraniPovrat} onChange={e=>change("planiraniPovrat",e.target.value)} disabled={busy}/></Field>
      </div>
    </Section>
    <Section title="Oprema za posudbu">
      {form.rows.map((r,index)=>{
        const item=catalog.find(c=>c.id===r.itemId&&c.source===r.source),decimal=["m","l","kg"].includes(item?.unit);
        return <div key={r.key} className="bk-loan-row">
          {form.rows.length>1&&<div className="bk-inline"><strong>Stavka {index+1}</strong><button type="button" className="bk-danger" disabled={busy} onClick={()=>change("rows",form.rows.filter(a=>a.key!==r.key))}>Ukloni</button></div>}
          <div className="bk-segments">{[["inventory","Iz inventure"],["manual","Ručna zaliha"]].map(([key,label])=><button type="button" key={key} className={r.source===key?"bk-selected":"bk-quiet"} disabled={busy} onClick={()=>{if(r.source!==key)changeRow(r.key,{source:key,itemId:"",kolicina:1});}}>{label}</button>)}</div>
          <EquipmentSelect key={r.source} items={catalog.filter(c=>c.source===r.source)} value={r.itemId} onChange={v=>changeRow(r.key,{itemId:v,kolicina:1})} vehicles={vehicles} disabled={busy} showAvailable/>
          <div className="bk-fields"><Field label={"Količina"+(item?" ("+item.unit+")":"")} required><input type="number" min={decimal?0.00000001:1} step={decimal?"any":1} required value={r.kolicina} onChange={e=>changeRow(r.key,{kolicina:e.target.value})} disabled={busy}/></Field><Field label="Napomena"><input value={r.napomena} onChange={e=>changeRow(r.key,{napomena:e.target.value})} disabled={busy}/></Field></div>
        </div>;
      })}
      {!record&&<button type="button" className="bk-quiet" disabled={busy||form.rows.length>=25} onClick={()=>change("rows",[...form.rows,blank()])}>+ Dodaj opremu</button>}
      <p className="bk-help">Raspoloživa količina umanjena je za sva aktivna zaduženja i posudbe. Ručna oprema dodaje se u zajedničku zalihu kroz Knjigu zaduženja.</p>
    </Section>
  </BookModal>;
}
function ReturnEditor({record,busy,error,close,save}){
  const [date,setDate]=useState(today),[amount,setAmount]=useState(loanQuantity(record)),decimal=["m","l","kg"].includes(record.jedinica);
  return <BookModal title="Evidentiraj povrat" description={record.inv+" · "+record.naziv} busy={busy} close={close} error={error} submit={e=>{e.preventDefault();save(date,amount);}} saveLabel="Potvrdi povrat"><div className="bk-fields"><Field label="Datum povrata" required><input type="date" required min={record.datumYMD} value={date} onChange={e=>setDate(e.target.value)} disabled={busy}/></Field><Field label={"Vraćena količina ("+record.jedinica+")"} required><input type="number" required min={decimal?0.00000001:1} step={decimal?"any":1} max={loanQuantity(record)} value={amount} onChange={e=>setAmount(e.target.value)} disabled={busy}/></Field></div><p className="bk-help">Moguće je vratiti dio posuđene količine. Ostatak i dalje ostaje aktivan.</p></BookModal>;
}
export default function Posudbe(){
  const session=useActiveOrg(),{orgId}=session;
  const canEdit=mayEdit(session,"posudbe")&&fullPage(session,"posudbe"),canDelete=mayDelete(session,"posudbe");
  // Čitanje samih posudbi ne zahtijeva pristup drugim evidencijama.
  const {data,readyBy,ready,error:loadError}=useBookData(orgId,NAMES),recordsReady=readyBy.posudbe;
  const [params,setParams]=useSearchParams(),[query,setQuery]=useState(""),[status,setStatus]=useState("open"),[modal,setModal]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const saving=useRef(false);
  const linkedId=params.get("oprema")||"",linkedMember=params.get("clan")||"";
  const stock=useMemo(()=>stockRows(data.skladiste),[data.skladiste]);
  const catalog=useMemo(()=>equipmentCatalog(data.inventar,stock,allReservations(data.zaduzenja,data.posudbe,"posudbe",modal?.record?.id),"",data.kontrolnaKnjiga),[data,stock,modal?.record?.id]);
  const rows=data.posudbe.map(r=>loanDisplay(r,stock,data.inventar));
  const recipient=r=>loanTarget(r,data.clanovi,data.vozila);
  const state=r=>temporaryLoanStatus(r,today());
  const shown=rows.filter(r=>(status==="all"||status==="open"&&activeLoan(r)||state(r)===status)&&(!linkedId||r.inventarId===linkedId||r.artikalId===linkedId||normalizeInv(r.inv)===normalizeInv(linkedId))&&(!linkedMember||r.clanId===linkedMember)&&rowSearch(query,[r.inv,r.naziv,recipient(r),r.napomena,r.kontakt])).sort((a,b)=>String(b.datumYMD).localeCompare(String(a.datumYMD)));
  const initial=linkedId?catalog.find(c=>c.id===linkedId||normalizeInv(c.inv)===normalizeInv(linkedId)):null;
  const open=value=>{setError("");setModal(value);};
  const close=()=>{if(!saving.current){setError("");setModal(null);}};
  useEffect(()=>{
    if(!ready||!canEdit||saving.current)return;
    const povrat=params.get("povrat"),novi=params.get("novi");if(!povrat&&!novi)return;
    if(povrat){const r=rows.find(r=>r.id===povrat&&activeLoan(r));if(r)open({type:"return",record:r});else setError("Posudba više nije aktivna.");}
    else open({type:"edit",initial});
    const next=new URLSearchParams(params);next.delete("povrat");next.delete("novi");setParams(next,{replace:true});
  },[params,ready,canEdit]);
  async function perform(action){if(saving.current||!canEdit||!ready)return;saving.current=true;setBusy(true);setError("");try{await action();setModal(null);}catch(e){setError(e.message||"Spremanje nije uspjelo.");}finally{saving.current=false;setBusy(false);}}
  const exportRows=()=>csvDownload("posudbe-opreme.csv",shown.map(r=>({"Inventarni broj":r.inv,Oprema:r.naziv,Primatelj:recipient(r),Količina:qtyLabel(r.kolicina),Jedinica:r.jedinica,Posuđeno:r.datumYMD,"Predviđeni povrat":r.planiraniPovrat,"Stvarni povrat":r.razduzenoDatum,Napomena:r.napomena})));
  return <div className="ft-books ft-loans"><header className="bk-header"><div><h2>Posudba opreme</h2><p>Privremeno posuđena oprema, rokovi i povrati. Trajna zaduženja vodi u Knjizi zaduženja.</p></div><div className="bk-actions"><button className="bk-quiet" disabled={!recordsReady||!shown.length} onClick={exportRows}>Izvoz CSV</button>{canEdit&&<button className="bk-primary" disabled={!ready||busy} onClick={()=>open({type:"edit",initial})}>+ Posudi opremu</button>}</div></header>
    <Stats stats={[{label:"Aktivne posudbe",value:recordsReady?rows.filter(activeLoan).length:"—",tone:"blue"},{label:"Rok povrata prošao",value:recordsReady?rows.filter(r=>state(r)==="overdue").length:"—",tone:"warning"},{label:"Vraćene stavke",value:recordsReady?rows.filter(r=>!activeLoan(r)).length:"—",tone:"good"}]}/>
    {loadError&&<div className="bk-error">{loadError}</div>}{error&&!modal&&<div className="bk-error" role="alert">{error}</div>}{mayEdit(session,"posudbe")&&!canEdit&&<div className="bk-warning">Za novu posudbu potreban je pregled povezanih evidencija radi provjere raspoloživosti.</div>}
    <section className="bk-panel"><header className="bk-panel-header"><h3>Popis posudbi</h3><span>{recordsReady?shown.length+" zapisa":"Učitavanje…"}</span></header>
      <div className="bk-filters"><Field label="Pretraži"><input type="search" placeholder="Oprema, inventarni broj, primatelj…" value={query} onChange={e=>setQuery(e.target.value)}/></Field><Field label="Status"><select value={status} onChange={e=>setStatus(e.target.value)}><option value="open">Sve aktivne</option><option value="overdue">Rok prošao</option><option value="returned">Vraćene</option><option value="all">Sve posudbe</option></select></Field>{(query||linkedId||linkedMember||status!=="open")&&<button className="bk-quiet" onClick={()=>{setQuery("");setStatus("open");setParams({},{replace:true});}}>Očisti filtre</button>}</div>
      {linkedId&&<div className="bk-link-filter">Prikaz povezane opreme: {initial?.naziv||linkedId}</div>}
      {!recordsReady?<Empty title="Učitavanje posudbi…"/>:!shown.length?<Empty title="Nema posudbi za ovaj prikaz"/>:<div className="bk-table-scroll"><table className="bk-table"><thead><tr>{["Inventarni broj i oprema","Primatelj","Količina","Posuđeno","Predviđeni povrat","Status / vraćeno","Napomena","Akcije"].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>
      {shown.map(r=><tr key={r.id}><td data-label="Oprema"><strong>{r.inv||"—"} · {r.naziv}</strong><small>{r.inventarId?"Inventura":"Ručna zaliha"}</small></td><td data-label="Primatelj"><strong>{recipient(r)}</strong><small>{r.primateljVrsta==="external"?"Vanjski primatelj":"Član DVD-a"}{r.kontakt?" · "+r.kontakt:""}</small></td><td data-label="Količina">{qtyLabel(r.kolicina)} {r.jedinica}</td><td data-label="Posuđeno">{formatCalendarDate(r.datumYMD)}</td><td data-label="Predviđeni povrat">{formatCalendarDate(r.planiraniPovrat)}</td><td data-label="Status">{state(r)==="returned"?<><Badge tone="good">Vraćeno</Badge><small>{formatCalendarDate(r.razduzenoDatum)}</small></>:<Badge tone={state(r)==="overdue"?"warning":"blue"}>{state(r)==="overdue"?"Rok prošao":"Posuđeno"}</Badge>}</td><td data-label="Napomena">{r.napomena||"—"}</td><td data-label="Akcije"><div className="bk-actions">{canEdit&&activeLoan(r)&&<><button className="bk-primary" disabled={busy||!ready} onClick={()=>open({type:"return",record:r})}>Vrati</button><button className="bk-quiet" disabled={busy||!ready} onClick={()=>open({type:"edit",record:r})}>Uredi</button></>}{canEdit&&canDelete&&<button className="bk-danger" disabled={busy||!ready} onClick={()=>{if(window.confirm("Obrisati pogrešno unesenu posudbu? Za stvarni povrat koristi Vrati."))perform(()=>removeTemporaryLoan(orgId,r.id));}}>Obriši</button>}</div></td></tr>)}
      </tbody></table></div>}
    </section>
    {modal?.type==="edit"&&<Editor record={modal.record} initial={modal.initial} initialMember={linkedMember} catalog={catalog} members={data.clanovi} vehicles={data.vozila} busy={busy} error={error} close={close} save={form=>perform(()=>saveTemporaryLoan(orgId,form,modal.record?.id))}/>}
    {modal?.type==="return"&&<ReturnEditor record={modal.record} busy={busy} error={error} close={close} save={(date,amount)=>perform(()=>returnTemporaryLoan(orgId,modal.record.id,date,amount))}/>}
  </div>;
}
