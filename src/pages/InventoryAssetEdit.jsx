import {useId,useState} from "react";
import {BookModal,Field,Section} from "../components/BookUI";
import {db} from "../lib/firebase";
import {saveAsset} from "../services/inventar";
import {activeInventoryCategories,nextInventoryNumber,normalizeNumberingSettings} from "./inventoryNumbering";
import {assetLocationKey,locationOptions} from "./inventoryLocations";
import {vehicleName} from "./evidencijaUtils";
import {JEDINICE,STANJA,STATUSI,NACINI,validateInventoryDraft} from "./inventoryEditUtils";

export default function InventoryAssetEdit({asset,ctx,close,saved}){
 const [draft,setDraft]=useState({...asset,numberMode:"keep",numberInput:asset.inv||""});
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const positionsId=useId();
 const stored=ctx.data.inventarPostavke.find(s=>s.id==="numeriranje");
 const settings={...stored,prefixes:normalizeNumberingSettings(stored?.prefixes)};
 const categories=activeInventoryCategories(settings);
 const counters=Object.fromEntries(ctx.data.inventarBrojaci.map(c=>[c.id,c.sequence]));
 const vehicles=ctx.data.vozila.map(v=>({id:v.id,label:vehicleName(v)})).sort((a,b)=>a.label.localeCompare(b.label,"hr"));
 const options=locationOptions(ctx.data.inventarLokacije,vehicles,ctx.data.inventar);
 const locations=[...new Set([...options.map(o=>o.name),"Vozila",asset.lokacija].filter(Boolean))];
 const change=(key,value)=>{
  setDraft(old=>({...old,[key]:value,...(key==="lokacija"&&old.lokacija!==value?{voziloId:"",podlokacija:""}:{}),...(key==="voziloId"&&old.voziloId!==value?{podlokacija:""}:{})}));setError("");
 };
 const input=(key,props={})=><input value={draft[key]??""} onChange={e=>change(key,e.target.value)} disabled={busy} {...props}/>;
 const select=(key,list,empty=false)=><select value={draft[key]??""} onChange={e=>change(key,e.target.value)} disabled={busy}>{empty&&<option value="">Odaberi…</option>}{list.map(val=><option key={val}>{val}</option>)}</select>;
 const submit=async e=>{
  e.preventDefault();if(busy)return;
  setError("");setBusy(true);
  try{
   const data=validateInventoryDraft(draft,categories,locations,vehicles,asset);
   await saveAsset(db,ctx.orgId,ctx.uid,data);saved();
  }catch(err){setError(err.message||"Spremanje nije uspjelo.");}
  finally{setBusy(false);}
 };
 return <BookModal title="Uredi opremu" description={asset.inv?asset.inv+" · "+asset.naziv:asset.naziv} wide close={close} submit={submit} busy={busy} error={error} saveLabel="Spremi izmjene">
   <Section title="Osnovni podaci"><div className="bk-fields">
    <Field label="Naziv opreme" required wide>{input("naziv",{required:true})}</Field>
    <Field label="Kategorija" required>{select("kategorija",[...new Set([...categories,asset.kategorija].filter(Boolean))],true)}</Field>
    <Field label="Inventarni broj">
      <select value={draft.numberMode} onChange={e=>change("numberMode",e.target.value)} disabled={busy}>
       <option value="keep">Zadrži {asset.inv||"bez broja"}</option><option value="manual">Upiši / promijeni broj</option><option value="auto">Generiraj broj</option>
      </select>
      {draft.numberMode==="manual"&&input("numberInput",{required:true,maxLength:40,placeholder:"npr. A013"})}
      {draft.numberMode==="auto"&&<small>Sljedeći broj: približno {nextInventoryNumber(draft.kategorija,counters,normalizeNumberingSettings(settings.prefixes))}.</small>}
    </Field>
    <Field label="Proizvođač">{input("proizvodac")}</Field><Field label="Model / tip">{input("model")}</Field>
    <Field label="Serijski broj">{input("serijski")}</Field><Field label="Godina proizvodnje">{input("godina",{type:"number",min:1900,max:2100,step:1})}</Field>
   </div></Section>
   <Section title="Lokacija i količina"><div className="bk-fields">
    <Field label="Lokacija" required>{select("lokacija",locations,true)}</Field>
    {draft.lokacija==="Vozila"&&<Field label="Vozilo" required><select required value={draft.voziloId||""} disabled={busy} onChange={e=>change("voziloId",e.target.value)}><option value="">Odaberi vozilo…</option>{vehicles.map(v=><option key={v.id} value={v.id}>{v.label}</option>)}</select></Field>}
    <Field label="Podlokacija / pozicija">{input("podlokacija",{list:positionsId,placeholder:"npr. L1 – lijevi boks 1"})}<datalist id={positionsId}>{(options.find(o=>o.key===assetLocationKey(draft))?.positions||[]).map(p=><option key={p} value={p}/>)}</datalist></Field>
    <Field label="Količina" required>{input("kolicina",{type:"number",required:true,min:0,step:"any"})}</Field>
    <Field label="Jedinica mjere">{select("jedinica",JEDINICE)}</Field>
    <Field label="Stanje">{select("stanje",STANJA)}</Field><Field label="Status">{select("status",STATUSI)}</Field>
    <Field label="Zadužena osoba">{input("zaduzenaOsoba")}</Field>
   </div></Section>
   <Section title="Nabava i dodatni podaci"><div className="bk-fields">
    <Field label="Datum nabave">{input("datumNabave",{type:"date"})}</Field>
    <Field label="Nabavna cijena po jedinici (€)">{input("cijena",{type:"number",min:0,step:"0.01"})}</Field>
    <Field label="Način nabave">{select("nacinNabave",NACINI,true)}</Field>
    <Field label="Posljednja inventura">{input("zadnjaInventura",{type:"date"})}</Field>
    <Field label="Opis / napomena" wide><textarea rows={4} value={draft.napomena??""} disabled={busy} onChange={e=>change("napomena",e.target.value)}/></Field>
   </div></Section>
 </BookModal>;
}
