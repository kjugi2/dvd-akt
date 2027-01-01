import {useEffect,useMemo,useState} from "react";
import {Link,useSearchParams} from "react-router-dom";
import {Page,Panel,useExpansion,Badge,Empty,DataTable,RouteButton,Stats,num,day} from "../components/ExpansionUI";
import {mayEdit,fullPage,mayView,mayDelete} from "./permissionsUtils";
import {DIRECTORY_SOURCES,SOURCE_NAMES,directoryRows,searchDirectory,findDirectoryNumber,findDirectoryAsset,labelCount,validUnit,directoryQRLink,directoryLocationOptions,filterDirectoryLocation} from "./equipmentDirectoryUtils";
import {activeLoan,loanQuantity} from "./evidencijaUtils";
import {QR,labelsPDF} from "./EquipmentLabels";
import {qrMatrix} from "./qrUtils";
import EquipmentScanner from "../components/EquipmentScanner";
import FireTrackIcon from "../components/FireTrackIcon";
import "./EquipmentDirectory.css";
import InventoryAssetEdit from "./InventoryAssetEdit";
import {createBookService} from "../services/evidencijeCore";
import {INVENTORY_REMOVAL_SOURCES} from "./inventoryRemoval";
import {db} from "../lib/firebase";
const books=createBookService(db);

const tone=r=>r.blocked||r.status==="Rashodovano"?"bad":r.status==="Posuđeno"||r.status==="Zaduženo"?"warning":r.status==="Nije evidentirano"?"neutral":"blue";
const qty=r=>r.quantity==null?"—":num(r.quantity)+" "+r.unit;
function EquipmentCard({row,ctx,unit,back}){
 const r=row,editable=k=>mayEdit(ctx.session,k)&&fullPage(ctx.session,k);
 const [editing,setEditing]=useState(null);
 const canEditAsset=!!r.asset&&editableInventory(ctx);
 const canRemoveAsset=!!r.asset&&["admin","superadmin"].includes(ctx.session.role)&&mayDelete(ctx.session,"inventar")&&INVENTORY_REMOVAL_SOURCES.every(k=>ctx.canView(k));
 const editReady=["inventar","vozila","inventarLokacije","inventarPostavke","inventarBrojaci"].every(k=>ctx.readyBy[k]);
 const remove=()=>{
   if(!canRemoveAsset||ctx.busy)return;
   if(!window.confirm(`Obrisati pogrešno unesenu stavku „${r.name}“${r.number?" ("+r.number+")":""}? Stavka će nestati iz popisa opreme i inventure. Povijest i rezervirani inventarni broj ostaju sačuvani. Nastaviti?`))return;
   ctx.perform(()=>books.removeInventoryMistake(ctx.orgId,ctx.uid,r.asset),"Pogrešan unos uklonjen iz popisa opreme i inventure.",back);
 };
 const op= r.asset?.id||r.manual?.id||r.number||r.primary.row.id;
 const hasUnit=validUnit(r,unit),[labelSize,setLabelSize]=useState(40),[allUnits,setAllUnits]=useState(false);
 const [selectedUnit,setSelectedUnit]=useState(hasUnit?Number(unit):0);
 useEffect(()=>{setSelectedUnit(hasUnit?Number(unit):0);setAllUnits(false);},[row.id,unit]);
 const qr=()=>directoryQRLink(ctx.orgId,r.number,selectedUnit||null,r.asset?.id);
 let url="",qrError="";
 if(r.number)try{url=qr();qrMatrix(url);}catch(e){qrError=e.message;}
 const target=r.open[0]||r.legacy||r.primary;
 const faultModule=target.module;
 const faultPage=editable("inventar")?"inventura":editable("kontrolnaKnjiga")?"kontrolna-knjiga":editable("zaduzenja")?"knjiga-zaduzenja":null;
 const faultReady=["inventar","skladiste","kontrolnaKnjiga"].every(k=>ctx.readyBy[k])&&mayView(ctx.session,"clanovi");
 const canFault=!!faultPage&&faultReady&&(mayEdit(ctx.session,faultModule)||mayEdit(ctx.session,"kontrolnaKnjiga"));
 const faultParams={oprema:op,operativa:r.open.length||r.legacy?"faultEnd":"faultStart",izvor:faultModule,stavka:target.row.id};
 const active=r.loans.filter(activeLoan),assigned=r.assignments.filter(activeLoan);
 const showWork=ctx.canView("kontrolnaKnjiga"),showLoans=ctx.canView("posudbe"),showAssignments=ctx.canView("zaduzenja");
 const printable=allUnits?labelCount(r):1;
 const print=()=>ctx.perform(async()=>{
   if(!r.number||printable>500)throw Error("Odaberi najviše 500 naljepnica po ispisu.");
   const asset={id:r.id,inv:r.number,naziv:r.name};
   const labels=Array.from({length:printable},(_,i)=>{const unit=allUnits&&printable>1?i+1:selectedUnit||null;return {asset,unit,url:directoryQRLink(ctx.orgId,r.number,unit,r.asset?.id)};});
   labels.forEach(l=>qrMatrix(l.url));await labelsPDF(ctx.orgId,ctx.orgName,labels,Number(labelSize));
 },"QR naljepnice pripremljene.");
 return <>
  <Panel title={r.name} action={<div className="eq-card-controls"><button className="bk-quiet" onClick={back}>← Popis opreme</button>{canEditAsset&&<button className="bk-primary" disabled={ctx.busy||!editReady} onClick={()=>setEditing(r.asset)}>Uredi opremu</button>}{canRemoveAsset&&<button className="bk-danger" disabled={ctx.busy} onClick={remove}>Obriši</button>}</div>}>
   <div className="eq-card-top">
    <div><div className="eq-number">{r.number||"Nedostaje inventarni broj"} {hasUnit&&<span className="eq-unit">Komad {unit}</span>}</div><div className="eq-tags"><Badge tone={tone(r)}>{r.status}</Badge>{r.sources.map((s,i)=><Badge key={s.module+":"+i}>{SOURCE_NAMES[s.module]}</Badge>)}</div>
      <dl className="eq-details">{[["Kategorija",r.category],["Lokacija",r.location],["Količina",qty(r)],["Raspoloživo",r.available==null?"Nije utvrđeno":num(r.available)+" "+r.unit],["Stanje",r.primary.row.stanje||"—"],["Serijski broj",r.primary.row.serijski||r.primary.row.serijskiBroj||"—"],["Proizvođač / model",[r.primary.row.proizvodac,r.primary.row.model].filter(Boolean).join(" · ")||"—"],["Zadnji pregled",r.work.find(w=>/pregled/i.test(w.naziv))?day(r.work.find(w=>/pregled/i.test(w.naziv)).datumYMD):"—"]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      {r.primary.row.napomena&&<p className="eq-note"><strong>Opis / napomena:</strong> {r.primary.row.napomena}</p>}
      {unit&&!hasUnit&&<p className="bk-warning">Oznaka komada više nije u aktualnoj količini.</p>}
      {hasUnit&&<p className="fx-muted">Oznaka komada unutar skupne stavke; posudbe i radovi vode se na zajedničkom inventarnom broju.</p>}
    </div>
    <div className="eq-label-card">
     <h4>QR naljepnica</h4>
     {r.number&&!qrError?<><div className="fx-qr"><QR url={url}/><b>{r.number}{selectedUnit?" / "+selectedUnit:""}</b></div>
      {labelCount(r)>1&&<><label className="bk-field"><span>Oznaka komada (0 = skupna)</span><input type="number" min="0" max={labelCount(r)} value={selectedUnit} onChange={e=>setSelectedUnit(Math.max(0,Math.min(labelCount(r),Math.trunc(Number(e.target.value)||0))))}/></label>
       <label className="fx-check"><input type="checkbox" checked={allUnits} onChange={e=>setAllUnits(e.target.checked)}/>Naljepnica za svaki komad ({labelCount(r)})</label></>}
      <select aria-label="Širina naljepnice" value={labelSize} onChange={e=>setLabelSize(e.target.value)}>{[30,40,50].map(n=><option key={n} value={n}>{n} mm</option>)}</select>
      <button className="bk-primary" disabled={ctx.busy||printable>500} onClick={print}>Preuzmi PDF naljepnice ({printable})</button>
     </>:<p className="fx-muted">{qrError||"Prvo dodijeli inventarni broj u izvornoj evidenciji."}</p>}
    </div>
   </div>
  </Panel>
  <Panel title="Što želiš napraviti?">
   <div className="eq-actions">
    {editable("kontrolnaKnjiga")&&r.number&&r.status!=="Rashodovano"&&[["Tjedni pregled","checkbook"],["Servis","wrench"],["Probni rad","clock"],["Ostalo","document"]].map(([type,icon])=><Link className="eq-action" key={type} to={ctx.route("kontrolna-knjiga",{oprema:op,rad:type})}><FireTrackIcon name={icon} size={22}/><strong>{type==="Ostalo"?"Drugi zapis rada":type}</strong></Link>)}
    {editable("posudbe")&&r.item&&r.item.selectable&&r.available>0&&<Link className="eq-action" to={ctx.route("posudbe",{oprema:op,novi:1})}><FireTrackIcon name="loan" size={22}/><strong>Posudi opremu</strong></Link>}
    {editable("zaduzenja")&&r.item&&r.item.selectable&&r.available>0&&<Link className="eq-action" to={ctx.route("knjiga-zaduzenja",{oprema:op,novi:1})}><FireTrackIcon name="clipboard" size={22}/><strong>Zaduži opremu</strong></Link>}
    {canFault&&r.number&&r.status!=="Rashodovano"&&<Link className="eq-action eq-fault" to={ctx.route(faultPage,faultParams)}><FireTrackIcon name="wrench" size={22}/><strong>{r.open.length||r.legacy?"Evidentiraj popravak":"Prijavi kvar"}</strong></Link>}
    {r.asset&&ctx.canView("inventar")&&<Link className="eq-action" to={ctx.route("inventura",{oprema:r.asset.id})}><FireTrackIcon name="boxes" size={22}/><strong>Otvori inventuru</strong></Link>}
    {showWork&&<Link className="eq-action" to={ctx.route("kontrolna-knjiga",{oprema:op})}><FireTrackIcon name="checkbook" size={22}/><strong>Kontrolna knjiga</strong></Link>}
    {showLoans&&<Link className="eq-action" to={ctx.route("posudbe",{oprema:op})}><FireTrackIcon name="loan" size={22}/><strong>Posudbe i povrati</strong></Link>}
   </div>
   {!r.item&&r.number&&<p className="fx-muted">Oprema je samo u kontrolnoj knjizi. Za posudbu ju prvo evidentiraj u inventuri ili ručnoj zalihi s istim inventarnim brojem.</p>}
   {r.blocked&&<p className="bk-warning">Oprema nije raspoloživa za novu posudbu ili zaduženje dok postoji kvar ili je rashodovana.</p>}
  </Panel>
  {showLoans&&<Panel title={"Aktivne posudbe ("+active.length+")"}>
   {ctx.readyBy.posudbe?<DataTable rows={active} columns={[["primatelj","Primatelj",x=>x.primateljNaziv||x.clanNaziv||x.voziloNaziv||"—"],["kolicina","Količina",x=>loanQuantity(x)+" "+(x.jedinica||"")],["datumYMD","Posuđeno",x=>day(x.datumYMD)],["planiraniPovrat","Rok povrata",x=>day(x.planiraniPovrat)],["akcija","",x=>editable("posudbe")&&<RouteButton to={ctx.route("posudbe",{oprema:op,povrat:x.id})}>Vrati opremu</RouteButton>]]} empty="Nema aktivnih posudbi."/>:<Empty title="Podaci nisu dostupni."/>}
  </Panel>}
  {showAssignments&&<Panel title={"Aktivna zaduženja ("+assigned.length+")"}>{ctx.readyBy.zaduzenja?<DataTable rows={assigned} columns={[["clanNaziv","Zaduženo",x=>x.clanNaziv||x.voziloNaziv||"—"],["kolicina","Količina",x=>loanQuantity(x)+" "+(x.jedinica||"")],["datumYMD","Datum",x=>day(x.datumYMD)],["akcija","",x=><RouteButton to={ctx.route("knjiga-zaduzenja",{oprema:op})}>Otvori</RouteButton>]]} empty="Nema aktivnih zaduženja."/>:<Empty title="Podaci nisu dostupni."/>}</Panel>}
  {showWork&&<Panel title="Povijest pregleda i održavanja">{ctx.readyBy.kontrolnaKnjiga?<DataTable rows={r.work.map(w=>({...w,id:w.key}))} columns={[["datumYMD","Datum",w=>day(w.datumYMD)],["naziv","Vrsta rada"],["korisnik","Član"],["stanje","Stanje"],["opis","Napomena"]]} empty="Još nema zapisa rada."/>:<Empty title="Podaci nisu dostupni."/>}</Panel>}
  {editing&&<InventoryAssetEdit asset={editing} ctx={ctx} close={()=>setEditing(null)} saved={()=>{setEditing(null);ctx.setProblem("");ctx.setMessage("Izmjene opreme spremljene u inventuru.");}}/>}
  <Panel title="Povijest kvarova"><DataTable rows={r.faults.map((f,i)=>({...f.fault,id:f.module+":"+f.row.id+":"+i}))} columns={[["datum","Datum prijave",f=>day(f.datum)],["opis","Opis"],["stanje","Stanje"],["zatvorenDatum","Popravak",f=>f.zatvorenDatum?day(f.zatvorenDatum):<Badge tone="warning">Otvoren</Badge>],["popravak","Napomena popravka"]]} empty="Nema evidentiranih prijava kvara u dostupnim evidencijama."/></Panel>
 </>;
}
export default function EquipmentDirectory(){
 const ctx=useExpansion("popisOpreme",DIRECTORY_SOURCES),[params,setParams]=useSearchParams();
 const [category,setCategory]=useState(""),[status,setStatus]=useState(""),[location,setLocation]=useState(""),[scan,setScan]=useState(false);
 const q=params.get("q")||"",number=params.get("broj"),legacy=params.get("oprema"),record=params.get("zapis"),unit=params.get("komad");
 const rows=useMemo(()=>directoryRows(ctx.data,ctx.readyBy),[ctx.data,ctx.readyBy]);
 const sourcesReady=["inventar","skladiste","kontrolnaKnjiga"].filter(k=>ctx.canView(k)).every(k=>ctx.readyBy[k]);
 const selected=number?findDirectoryNumber(rows,number):legacy?findDirectoryAsset(rows,legacy):record?rows.find(r=>r.id===record):null;
 const locations=directoryLocationOptions(rows,ctx.data.vozila);
 const visible=filterDirectoryLocation(searchDirectory(rows,q),location).filter(r=>(!category||r.category===category)&&(!status||(status==="fault"?r.blocked&&r.status!=="Rashodovano":status==="retired"?r.status==="Rashodovano":status==="borrowed"?r.loans.some(activeLoan):r.number==="")));
 useEffect(()=>{
   if(params.get("scan")){setScan(true);const next=new URLSearchParams(params);next.delete("scan");setParams(next,{replace:true});}
   else if(params.get("brzo")&&sourcesReady){const match=findDirectoryNumber(rows,q);setParams(match?{broj:match.number}:q?{q}:{},{replace:true});}
 },[params,sourcesReady]);
 const listParams=()=>{const next=new URLSearchParams(params);for(const key of ["oprema","broj","zapis","komad","brzo"])next.delete(key);return next;};
 const show=r=>{const next=listParams();if(r.asset)next.set("oprema",r.asset.id);else if(r.number)next.set("broj",r.number);else next.set("zapis",r.id);setParams(next);};
 const back=()=>setParams(listParams());
 const scanned=target=>{setScan(false);setParams(target);};
 return <Page title="Popis opreme" subtitle="Jedinstven pregled opreme, QR naljepnica, posudbi i održavanja." ctx={ctx} action={<button className="bk-primary" onClick={()=>setScan(true)}><FireTrackIcon name="qr"/> Skeniraj QR</button>}>
  {!sourcesReady?<Empty title="Učitavanje dostupne opreme…">Ako se podaci ne učitaju, provjeri vezu ili dodijeljene dozvole.</Empty>:number||legacy||record?selected?<EquipmentCard key={selected.id} row={selected} ctx={ctx} unit={unit} back={back}/>:<Panel title="Oprema nije pronađena"><p>Oznaka {number||legacy||record} nije u dostupnoj evidenciji ovog DVD-a.</p><button className="bk-quiet" onClick={back}>Povratak na popis</button></Panel>:<>
    <Stats stats={[{label:"Inventarske stavke",value:rows.length},{label:"Za servis / kvar",value:rows.filter(r=>r.blocked&&r.status!=="Rashodovano").length,tone:"warning"},{label:"Posuđene stavke",value:ctx.readyBy.posudbe?rows.filter(r=>r.loans.some(activeLoan)).length:"—"},{label:"Bez inventarnog broja",value:rows.filter(r=>!r.number).length}]}/>
    <Panel title="Sva dostupna oprema" action={editableInventory(ctx)&&<RouteButton to={ctx.route("inventura")}>+ Dodaj u inventuru</RouteButton>}>
     <div className="eq-filters"><input aria-label="Pretraži opremu" type="search" value={q} placeholder="Naziv, inventarni broj, serijski broj…" onChange={e=>setParams(e.target.value?{q:e.target.value}:{},{replace:true})}/><select aria-label="Kategorija" value={category} onChange={e=>setCategory(e.target.value)}><option value="">Sve kategorije</option>{[...new Set(rows.map(r=>r.category))].sort((a,b)=>a.localeCompare(b,"hr")).map(c=><option key={c}>{c}</option>)}</select><select aria-label="Status" value={status} onChange={e=>setStatus(e.target.value)}><option value="">Svi statusi</option><option value="fault">Kvar / servis</option><option value="borrowed">Posuđeno</option><option value="retired">Rashodovano</option><option value="noNumber">Bez inventarnog broja</option></select><select aria-label="Lokacija ili vozilo" value={location} onChange={e=>setLocation(e.target.value)}><option value="">Sve lokacije i vozila</option>{locations.some(l=>l.value.startsWith("vehicle:"))&&<option value="vehicles">Sva vozila</option>}{locations.map(l=><option key={l.value} value={l.value}>{l.label}</option>)}</select>{(q||category||status||location)&&<button type="button" className="bk-quiet" onClick={()=>{setParams({});setCategory("");setStatus("");setLocation("");}}>Poništi filtre</button>}</div>
     <p className="fx-muted">{visible.length} od {rows.length} stavki. Prikazane su samo evidencije za koje imaš pristup.</p>
     <div className="eq-list">{visible.map(r=><button type="button" className="eq-list-row" key={r.id} onClick={()=>show(r)}><span className="eq-list-icon"><FireTrackIcon name="equipment" size={23}/></span><span className="eq-list-name"><small>{r.number||"Bez inv. broja"}</small><strong>{r.name}</strong><span>{r.category} · {r.location}</span></span><span className="eq-list-qty">{qty(r)}</span><Badge tone={tone(r)}>{r.status}</Badge><FireTrackIcon name="chevron"/></button>)}</div>
     {!visible.length&&<Empty title="Nema opreme u ovom prikazu."/>}
    </Panel>
  </>}
  {scan&&<EquipmentScanner orgId={ctx.orgId} close={()=>setScan(false)} onScan={scanned}/>}
 </Page>;
}
function editableInventory(ctx){return mayEdit(ctx.session,"inventar")&&fullPage(ctx.session,"inventar");}
