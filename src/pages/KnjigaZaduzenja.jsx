import {mayDelete} from "./permissionsUtils";
import {useState,useMemo,useRef,useEffect} from "react";
import {Link,useSearchParams} from "react-router-dom";
import useActiveOrg from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import {normalizeCalendarDate,formatCalendarDate} from "./calendarDates";
import {saveManualStock,removeManualStock,saveLoans,returnLoan,removeLoan} from "../services/evidencije";
import {BookModal,Field,Section,Stats,Badge,Empty,MemberSelect,VehicleSelect,EquipmentSelect} from "../components/BookUI";
import {
  UNITS,stockRows,inventoryNumber,normalizeInv,matchInventory,matchByNumber,memberName,vehicleName,
  equipmentCatalog,allReservations,loanDisplay,loanTarget,activeLoan,loanQuantity,qtyLabel,rowSearch,assetLocation,csvDownload,
} from "./evidencijaUtils";
import "./Evidencije.css";
import {OperationalSection} from "../components/OperationalUI";

const NAMES=["skladiste","zaduzenja","posudbe","inventar","clanovi","vozila","kontrolnaKnjiga"];
const today=()=>normalizeCalendarDate(new Date());
const rowId=()=>Math.random().toString(36).slice(2);
const blankRow=(source="inventory",itemId="")=>({key:rowId(),source,itemId,kolicina:1,oznaka:"",napomena:""});
const sourceName=s=>s==="inventory"?"Inventura":"Ručna zaliha";

function StockEditor({row,prefill,assets,stock,controls,close,busy,error,save,openInventory}){
  const [form,setForm]=useState(()=>({inv:inventoryNumber(row)||inventoryNumber(prefill),naziv:row?.naziv||prefill?.naziv||"",ukupno:row?.ukupno??1,jedinica:row?.jedinica||"kom"}));
  const change=(k,v)=>setForm(prev=>({...prev,[k]:v}));
  const match=matchInventory(assets,form.inv),duplicate=matchByNumber(stock,form.inv,row?.id),controlMatch=matchByNumber(controls,form.inv);
  const oldSame=!!row&&inventoryNumber(row).replace(/\s+/g,"").toUpperCase()===String(form.inv).replace(/\s+/g,"").toUpperCase();
  return <BookModal title={row?"Uredi ručnu zalihu":"Dodaj ručnu opremu"} description="Za opremu koja još nije evidentirana u inventuri. Inventarni broj je obavezan." busy={busy} disableSave={!!duplicate||(!!match&&!oldSame)} error={error} close={close} submit={e=>{e.preventDefault();if(!duplicate&&(!match||oldSame))save(form);}} saveLabel={row?"Spremi izmjene":"Dodaj opremu"}>
    <Section title="Oprema"><div className="bk-fields">
      <Field label="Inventarni broj" required><input required value={form.inv} onChange={e=>change("inv",e.target.value)} disabled={busy}/></Field>
      <Field label="Naziv opreme" required><input required value={form.naziv} onChange={e=>change("naziv",e.target.value)} disabled={busy}/></Field>
      <Field label="Ukupna količina" required><input type="number" min="0" step={["kom","par","komplet"].includes(form.jedinica)?1:"any"} required value={form.ukupno} onChange={e=>change("ukupno",e.target.value)} disabled={busy}/></Field>
      <Field label="Jedinica mjere"><select value={form.jedinica} onChange={e=>change("jedinica",e.target.value)} disabled={busy}>{UNITS.map(u=><option key={u}>{u}</option>)}</select></Field>
    </div>
    {match&&<div className="bk-warning"><strong>Oprema već postoji u inventuri</strong><span>{inventoryNumber(match)} — {match.naziv}. Za nova zaduženja koristi postojeću inventarsku stavku.</span><button type="button" className="bk-quiet" onClick={()=>openInventory(match)} disabled={busy}>Zaduži iz inventure</button></div>}
    {controlMatch&&!match&&<div className="bk-picker-preview"><strong>Postoji u kontrolnoj knjizi</strong><span>{controlMatch.naziv}. Isti inventarni broj povezuje dvije evidencije.</span><button type="button" className="bk-quiet" onClick={()=>change("naziv",controlMatch.naziv)} disabled={busy}>Preuzmi naziv</button></div>}
    {duplicate&&<div className="bk-warning"><strong>Inventarni broj već postoji u ručnoj zalihi</strong><span>{duplicate.naziv} — ne stvaraj drugi isti artikl.</span></div>}
    </Section>
  </BookModal>;
}
function LoanEditor({record,catalog,members,vehicles,initial,initialMember,initialVehicle,close,busy,error,save}){
  const [form,setForm]=useState(()=>({
    target:record?.voziloId&&!record.clanId||!record&&initialVehicle?"vehicle":"member",
    clanId:record?.clanId||initialMember||"",voziloId:record?.voziloId||initialVehicle||"",datumYMD:normalizeCalendarDate(record?.datumYMD)||today(),
    rows:record?[{key:rowId(),source:record.inventarId?"inventory":"manual",itemId:record.inventarId||record.artikalId||"",kolicina:loanQuantity(record),oznaka:record.oznaka||"",napomena:record.napomena||""}]:[blankRow(initial?.source||"inventory",initial?.id||"")],
  }));
  const change=(k,v)=>setForm(prev=>({...prev,[k]:v}));
  const changeRow=(key,values)=>setForm(prev=>({...prev,rows:prev.rows.map(r=>r.key===key?{...r,...values}:r)}));
  return <BookModal title={record?"Uredi zaduženje":"Zaduži opremu"} description="Zaduži člana ili vozilo. Možeš kombinirati stavke iz inventure i ručne zalihe." close={close} busy={busy} error={error} wide submit={e=>{e.preventDefault();save(form);}} saveLabel={record?"Spremi izmjene":"Potvrdi zaduženje"}>
    <Section title="Zaduženik">
      <div className="bk-segments">{[["member","Član"],["vehicle","Vozilo"]].map(([key,label])=><button type="button" className={form.target===key?"bk-selected":"bk-quiet"} key={key} onClick={()=>change("target",key)} disabled={busy}>{label}</button>)}</div>
      <div className="bk-fields">
        {form.target==="member"?<Field label="Član" required><MemberSelect members={members} value={form.clanId} onChange={v=>change("clanId",v)} required disabled={busy}/></Field>:<Field label="Vozilo" required><VehicleSelect vehicles={vehicles} value={form.voziloId} onChange={v=>change("voziloId",v)} required disabled={busy} placeholder="Odaberi vozilo…"/></Field>}
        <Field label="Datum zaduženja" required><input type="date" required value={form.datumYMD} onChange={e=>change("datumYMD",e.target.value)} disabled={busy}/></Field>
      </div>
    </Section>
    <Section title="Oprema za zaduženje">
      {form.rows.map((r,index)=>{
        const selected=catalog.find(c=>c.id===r.itemId&&c.source===r.source);
        return <div key={r.key} className="bk-loan-row">
          {form.rows.length>1&&<div className="bk-inline"><strong>Stavka {index+1}</strong><button className="bk-danger" type="button" disabled={busy} onClick={()=>change("rows",form.rows.filter(a=>a.key!==r.key))}>Ukloni</button></div>}
          <div className="bk-segments">{[["inventory","Iz inventure"],["manual","Ručna zaliha"]].map(([key,label])=><button type="button" key={key} className={r.source===key?"bk-selected":"bk-quiet"} disabled={busy} onClick={()=>{if(r.source!==key)changeRow(r.key,{source:key,itemId:"",kolicina:1});}}>{label}</button>)}</div>
          <EquipmentSelect key={r.source} items={catalog.filter(c=>c.source===r.source)} value={r.itemId} onChange={v=>changeRow(r.key,{itemId:v,kolicina:1})} vehicles={vehicles} disabled={busy} showAvailable/>
          {r.source==="manual"&&!catalog.some(c=>c.source==="manual"&&c.selectable)&&<p className="bk-help">Nema ručne opreme s inventarnim brojem. Zatvori obrazac i dodaj je gumbom „Ručna oprema”.</p>}
          {selected&&!selected.selectable&&<p className="bk-warning">Stavka nije dostupna za zaduživanje. Provjeri inventarni broj, stanje ili koristi povezanu inventarsku stavku.</p>}
          <div className="bk-fields">
            <Field label={"Količina"+(selected?" ("+selected.unit+")":"")} required><input type="number" min={selected&&["m","l","kg"].includes(selected.unit)?0.00000001:1} step={selected&&["m","l","kg"].includes(selected.unit)?"any":1} required value={r.kolicina} onChange={e=>changeRow(r.key,{kolicina:e.target.value})} disabled={busy}/></Field>
            <Field label="Dodatna oznaka / serijski broj"><input value={r.oznaka} onChange={e=>changeRow(r.key,{oznaka:e.target.value})} disabled={busy}/></Field>
            <Field label="Napomena" wide><input value={r.napomena} onChange={e=>changeRow(r.key,{napomena:e.target.value})} disabled={busy}/></Field>
          </div>
        </div>;
      })}
      {!record&&<button type="button" className="bk-quiet" disabled={busy||form.rows.length>=25} onClick={()=>change("rows",[...form.rows,blankRow()])}>+ Dodaj još jednu stavku</button>}
    </Section>
  </BookModal>;
}
function ReturnEditor({record,close,busy,error,save}){
  const [date,setDate]=useState(today),[amount,setAmount]=useState(loanQuantity(record));
  return <BookModal title="Razduži opremu" description={record.inv+" · "+record.naziv+" — povijest ostaje u evidenciji."} close={close} busy={busy} error={error} submit={e=>{e.preventDefault();save(date,amount);}} saveLabel="Potvrdi razduženje">
    <Section title="Povrat opreme"><div className="bk-fields">
      <Field label="Datum razduženja" required><input type="date" required value={date} min={normalizeCalendarDate(record.datumYMD)||undefined} onChange={e=>setDate(e.target.value)} disabled={busy}/></Field>
      <Field label={"Količina za povrat ("+record.jedinica+")"} required><input type="number" required min={["kom","par","komplet"].includes(record.jedinica)?1:0.00000001} max={record.kolicina} step={["kom","par","komplet"].includes(record.jedinica)?1:"any"} value={amount} onChange={e=>setAmount(e.target.value)} disabled={busy}/></Field>
    </div><p className="bk-help">Aktivno zaduženo: {qtyLabel(record.kolicina)} {record.jedinica}. Možeš vratiti sve ili dio količine.</p></Section>
  </BookModal>;
}

function Workspace({orgId}){
  const canDelete=mayDelete(useActiveOrg(),"zaduzenja");
  const {data,ready,error:loadError}=useBookData(orgId,NAMES);
  const stock=useMemo(()=>stockRows(data.skladiste),[data.skladiste]);
  const {zaduzenja:loans,inventar:assets,clanovi:members,vozila:vehicles}=data;
  const [params,setParams]=useSearchParams();
  const linkedId=params.get("oprema")||"",linkedMember=params.get("clan")||"",linkedVehicle=params.get("vozilo")||"";
  const [tab,setTab]=useState("loans"),[q,setQ]=useState(""),[status,setStatus]=useState("active"),[source,setSource]=useState("");
  const [stockQ,setStockQ]=useState(""),[stockSource,setStockSource]=useState("");
  const [modal,setModal]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const busyRef=useRef(false);
  const catalog=useMemo(()=>equipmentCatalog(assets,stock,allReservations(loans,data.posudbe),"",data.kontrolnaKnjiga),[assets,stock,loans,data.posudbe,data.kontrolnaKnjiga]);
  const displays=loans.map(z=>loanDisplay(z,stock,assets));
  const active=displays.filter(activeLoan),returned=displays.length-active.length;
  const filtered=displays.filter(z=>(status==="all"||(status==="active")===activeLoan(z))&&(!source||(source==="inventory")===Boolean(z.inventarId))&&
    (!linkedId||z.inventarId===linkedId||normalizeInv(z.inv)===normalizeInv(linkedId)||z.artikalId===linkedId)&&(!linkedMember||z.clanId===linkedMember)&&(!linkedVehicle||z.voziloId===linkedVehicle)&&
    rowSearch(q,[z.inv,z.naziv,z.oznaka,z.datumYMD,z.napomena,loanTarget(z,members,vehicles)])).sort((a,b)=>String(b.datumYMD||"").localeCompare(String(a.datumYMD||"")));
  const filteredStock=catalog.filter(c=>(!stockSource||c.source===stockSource)&&rowSearch(stockQ,[c.inv,c.naziv,c.row.kategorija,assetLocation(c.row,vehicles)]));
  const initial=linkedId?catalog.find(c=>c.id===linkedId||normalizeInv(c.inv)===normalizeInv(linkedId)):null;
  const manualPrefill=linkedId&&!initial?data.kontrolnaKnjiga.find(c=>normalizeInv(inventoryNumber(c))===normalizeInv(linkedId)):null;
  const filter=(key,value)=>{const next=new URLSearchParams(params);if(value)next.set(key,value);else next.delete(key);setParams(next,{replace:true});};
  const clear=()=>{setQ("");setStatus("all");setSource("");setParams({}, {replace:true});};
  const open=(value)=>{setError("");setModal(value);};
  const close=()=>{if(!busyRef.current){setError("");setModal(null);}};
  useEffect(()=>{
    if(!ready||busyRef.current)return;
    const newLoan=params.get("novi"),returnId=params.get("povrat");
    if(params.get("operativa"))setTab("stock");
    if(!newLoan&&!returnId)return;
    setTab("loans");
    if(returnId){const row=displays.find(z=>z.id===returnId&&activeLoan(z));if(row)open({type:"return",record:row});else setError("Zaduženje više nije aktivno.");}
    else open(manualPrefill?{type:"stock",prefill:manualPrefill}:{type:"loan",initial});
    const next=new URLSearchParams(params);next.delete("novi");next.delete("povrat");setParams(next,{replace:true});
  },[ready,params]);
  async function perform(action,closeModal=true){
    if(busyRef.current)return;busyRef.current=true;setBusy(true);setError("");
    try{await action();if(closeModal)setModal(null);}
    catch(e){setError(e?.message||"Spremanje nije uspjelo.");}
    finally{busyRef.current=false;setBusy(false);}
  }
  const exportRows=()=>csvDownload("knjiga-zaduzenja.csv",filtered.map(z=>({Inventarni_broj:z.inv,Artikl:z.naziv,Izvor:sourceName(z.inventarId?"inventory":"manual"),Zaduženik:loanTarget(z,members,vehicles),Količina:z.kolicina,Jedinica:z.jedinica,Oznaka:z.oznaka,Datum_zaduženja:z.datumYMD,Datum_razduženja:z.razduzenoDatum||"",Napomena:z.napomena})));
  return <div className="ft-books">
    <header className="bk-header"><div><h2>Knjiga zaduženja</h2><p>Trajna zaduženja članova i vozila. Privremene posudbe vodi u zasebnoj kartici Posudba opreme.</p></div><div className="bk-actions"><button className="bk-quiet" disabled={!ready||busy} onClick={()=>open({type:"stock"})}>+ Ručna oprema</button><button className="bk-primary" disabled={!ready||busy} onClick={()=>open(manualPrefill?{type:"stock",prefill:manualPrefill}:{type:"loan",initial})}>+ Zaduži opremu</button></div></header>
    <Stats stats={[{label:"Aktivna zaduženja",value:active.length,tone:"blue"},{label:"Zaduženi članovi",value:new Set(active.map(z=>z.clanId).filter(Boolean)).size},{label:"Zadužena vozila",value:new Set(active.map(z=>z.voziloId).filter(Boolean)).size},{label:"Razduženi zapisi",value:returned,tone:"good"}]}/>
    {loadError&&<div className="bk-error" role="alert">{loadError}</div>}{error&&!modal&&<div className="bk-error" role="alert">{error}</div>}
    <div className="bk-tabs">{[["loans","Zaduženja i povijest"],["stock","Oprema i dostupnost"]].map(([k,label])=><button className={tab===k?"bk-selected":"bk-quiet"} key={k} onClick={()=>setTab(k)}>{label}</button>)}</div>
    {(tab==="stock"||params.get("operativa"))&&<OperationalSection orgId={orgId} scope="equipment" linkedId={linkedId}/>}
    {tab==="loans"?<section className="bk-panel">
      <header className="bk-panel-header"><h3>Popis zaduženja</h3><span>{filtered.length} zapisa</span><button className="bk-quiet" disabled={!filtered.length||!ready} onClick={exportRows}>Izvoz CSV</button></header>
      <div className="bk-filters">
        <Field label="Pretraži"><input type="search" value={q} placeholder="Inv. broj, naziv, član…" onChange={e=>setQ(e.target.value)}/></Field>
        <Field label="Status"><select value={status} onChange={e=>setStatus(e.target.value)}><option value="active">Aktivno</option><option value="returned">Razduženo</option><option value="all">Svi zapisi</option></select></Field>
        <Field label="Izvor"><select value={source} onChange={e=>setSource(e.target.value)}><option value="">Svi izvori</option><option value="inventory">Inventura</option><option value="manual">Ručna zaliha</option></select></Field>
        <Field label="Član"><select value={linkedMember} onChange={e=>filter("clan",e.target.value)}><option value="">Svi članovi</option>{members.map(c=><option key={c.id} value={c.id}>{memberName(c)}</option>)}</select></Field>
        <Field label="Vozilo"><select value={linkedVehicle} onChange={e=>filter("vozilo",e.target.value)}><option value="">Sva vozila</option>{vehicles.map(v=><option key={v.id} value={v.id}>{vehicleName(v)}</option>)}</select></Field>
        {(q||status!=="all"||source||linkedId||linkedMember||linkedVehicle)&&<button className="bk-quiet" onClick={clear}>Očisti filtre</button>}
      </div>
      {linkedId&&<div className="bk-link-filter">Prikaz opreme: {initial?initial.inv+" · "+initial.naziv:linkedId}</div>}
      {!ready&&!loadError?<Empty title="Učitavanje evidencije…"/>:!filtered.length?<Empty title="Nema zaduženja za ovaj prikaz" action={<button className="bk-quiet" disabled={!ready||busy} onClick={()=>open(manualPrefill?{type:"stock",prefill:manualPrefill}:{type:"loan",initial})}>Zaduži opremu</button>}/>:<div className="bk-table-scroll"><table className="bk-table"><thead><tr>{["Inventarni broj","Oprema","Zaduženik","Količina","Datum zaduženja","Status","Napomena","Akcije"].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>
        {filtered.map(z=><tr key={z.id}>
          <td data-label="Inventarni broj"><strong>{z.inv||"—"}</strong><small>{z.oznaka&&z.oznaka!==z.inv?z.oznaka:""}</small></td>
          <td data-label="Oprema"><strong>{z.naziv}</strong><small><Badge tone={z.inventarId?"blue":"neutral"}>{sourceName(z.inventarId?"inventory":"manual")}</Badge></small></td>
          <td data-label="Zaduženik"><strong>{loanTarget(z,members,vehicles)}</strong><small>{z.voziloId&&!z.clanId?"Vozilo":"Član"}</small></td>
          <td data-label="Količina">{qtyLabel(z.kolicina)} {z.jedinica}</td><td data-label="Datum">{formatCalendarDate(z.datumYMD)}</td>
          <td data-label="Status">{activeLoan(z)?<Badge tone="warning">Zaduženo</Badge>:<><Badge tone="good">Razduženo</Badge><small>{formatCalendarDate(z.razduzenoDatum)}</small></>}</td>
          <td data-label="Napomena">{z.napomena||"—"}</td>
          <td data-label="Akcije"><div className="bk-actions">{activeLoan(z)&&<><button className="bk-primary" disabled={!ready||busy} onClick={()=>open({type:"return",record:z})}>Razduži</button><button className="bk-quiet" disabled={!ready||busy} onClick={()=>open({type:"loan",record:z})}>Uredi</button></>}<button className="bk-danger" disabled={!canDelete||!ready||busy} onClick={()=>{if(window.confirm("Obrisati pogrešno uneseno zaduženje? Za stvarni povrat koristi Razduži."))perform(()=>removeLoan(orgId,z.id),false);}}>Obriši</button></div></td>
        </tr>)}
      </tbody></table></div>}
    </section>:<section className="bk-panel">
      <header className="bk-panel-header"><h3>Oprema iz inventure i ručne zalihe</h3><span>{filteredStock.length} stavki</span><button className="bk-quiet" disabled={!ready||busy} onClick={()=>open({type:"stock"})}>+ Ručna oprema</button></header>
      <div className="bk-filters"><Field label="Pretraži opremu"><input type="search" value={stockQ} onChange={e=>setStockQ(e.target.value)} placeholder="Inv. broj, naziv, lokacija…"/></Field><Field label="Izvor"><select value={stockSource} onChange={e=>setStockSource(e.target.value)}><option value="">Svi izvori</option><option value="inventory">Inventura</option><option value="manual">Ručna zaliha</option></select></Field></div>
      {!ready&&!loadError?<Empty title="Učitavanje opreme…"/>:!filteredStock.length?<Empty title="Nema opreme u prikazu"/>:<div className="bk-table-scroll"><table className="bk-table"><thead><tr>{["Inventarni broj","Oprema","Izvor / lokacija","Ukupno","Dostupno","Akcije"].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>
        {filteredStock.map(c=><tr key={c.source+":"+c.id}>
          <td data-label="Inv. broj"><strong>{c.inv||"—"}</strong>{!c.inv&&<small>Upiši broj u evidenciju.</small>}</td><td data-label="Oprema"><strong>{c.naziv}</strong>{c.linked&&<small>Pronađeno u inventuri – {c.linked.inv}</small>}{c.faultBlocked&&<small>Oprema nije dostupna zbog kvara ili statusa u inventuri.</small>}{c.externalAssignment&&<small>Inventura označava stavku zaduženom; nema aktivnog zapisa u knjizi. Provjeri stanje u inventuri.</small>}</td>
          <td data-label="Izvor / lokacija"><Badge tone={c.source==="inventory"?"blue":"neutral"}>{sourceName(c.source)}</Badge><small>{assetLocation(c.row,vehicles)}</small></td>
          <td data-label="Ukupno">{qtyLabel(c.total)} {c.unit}</td><td data-label="Dostupno"><Badge tone={c.selectable&&c.available>0?"good":"warning"}>{c.linked?"Koristi inventuru":!c.selectable?"Nedostupno":qtyLabel(Math.max(0,c.available))+" "+c.unit}</Badge>{c.available<0&&<small>Zaduženo više od evidentirane količine.</small>}</td>
          <td data-label="Akcije"><div className="bk-actions">{c.linked?<button className="bk-quiet" disabled={busy||!ready} onClick={()=>open({type:"loan",initial:{source:"inventory",id:c.linked.id}})}>Koristi inventuru</button>:<button className="bk-primary" disabled={busy||!ready||!c.selectable||c.available<=0} onClick={()=>open({type:"loan",initial:c})}>Zaduži</button>}
          {c.source==="manual"?<><Link className="bk-link" to={`/app/${orgId}/kontrolna-knjiga?oprema=${encodeURIComponent(c.inv||c.id)}`}>Kontrolna knjiga ›</Link><button className="bk-quiet" disabled={busy||!ready} onClick={()=>open({type:"stock",row:c.row})}>Uredi</button><button className="bk-danger" disabled={!canDelete||busy||!ready||!!c.row.operativniKvarovi?.length||allReservations(loans,data.posudbe).some(z=>z.artikalId===c.id)} onClick={()=>{if(window.confirm("Ukloniti ručnu zalihu bez povijesti zaduženja?"))perform(()=>removeManualStock(orgId,c.id),false);}}>Obriši</button></>:<Link className="bk-link" to={`/app/${orgId}/kontrolna-knjiga?oprema=${encodeURIComponent(c.id)}`}>Kontrolna knjiga ›</Link>}</div></td>
        </tr>)}
      </tbody></table></div>}
    </section>}
    {modal?.type==="stock"&&<StockEditor row={modal.row} prefill={modal.prefill} assets={assets} stock={stock} controls={data.kontrolnaKnjiga} close={close} busy={busy} error={error} save={form=>perform(()=>saveManualStock(orgId,form,modal.row?.id))} openInventory={a=>open({type:"loan",initial:{source:"inventory",id:a.id}})}/>}
    {modal?.type==="loan"&&<LoanEditor record={modal.record} catalog={modal.record?equipmentCatalog(assets,stock,allReservations(loans,data.posudbe,"zaduzenja",modal.record.id),"",data.kontrolnaKnjiga):catalog} members={members} vehicles={vehicles} initial={modal.initial} initialMember={linkedMember} initialVehicle={linkedVehicle} close={close} busy={busy} error={error} save={form=>perform(()=>saveLoans(orgId,form,modal.record?.id))}/>}
    {modal?.type==="return"&&<ReturnEditor record={modal.record} close={close} busy={busy} error={error} save={(date,amount)=>perform(()=>returnLoan(orgId,modal.record.id,date,amount))}/>}
  </div>;
}
export default function KnjigaZaduzenja(){
  const {orgId,loading}=useActiveOrg();
  if(loading||!orgId)return <p>Učitavanje DVD-a…</p>;
  return <Workspace key={orgId} orgId={orgId}/>;
}
