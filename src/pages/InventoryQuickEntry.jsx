import {useEffect,useRef,useState} from "react";
import FireTrackIcon from "../components/FireTrackIcon";
import {assetLocationKey,locationValues,locationPayload} from "./inventoryLocations.js";
import {nextInventoryNumber} from "./inventoryNumbering.js";
import InventoryNameInput from "./InventoryNameInput";
import {updateEquipmentName} from "./inventoryNameSuggestions.js";

const empty=()=>({naziv:"",kolicina:"1",jedinica:"kom",kategorija:"Ostala oprema",numberMode:"later",numberInput:"",proizvodac:"",model:"",serijski:"",datumNabave:"",napomena:""});
export default function InventoryQuickEntry({prefixes,counters,options,items,categories,nameCatalog,canEdit,canDelete,onDetails,onSave,onLocation,onRemoveLocation}){
 const [key,setKey]=useState(""),[position,setPosition]=useState(""),[draft,setDraft]=useState(empty),[editor,setEditor]=useState(null),[notice,setNotice]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [manualCategory,setManualCategory]=useState(false);
 const nameRef=useRef(null),editorRef=useRef(null),selectedRef=useRef(null),selected=options.find(o=>o.key===key)||null;
 const rows=items.filter(a=>assetLocationKey(a)===key&&(!position||a.podlokacija===position));
 const put=(k,v)=>setDraft(d=>({...d,[k]:v}));
 const changeName=(name,selected=null)=>{setDraft(d=>updateEquipmentName(d,name,nameCatalog,manualCategory,selected));if(selected?.category)setManualCategory(false);};
 const changeCategory=value=>{setManualCategory(true);put("kategorija",value);};
 const select=o=>{setKey(o.key);setPosition("");setError("");setNotice("");};
 useEffect(()=>{if(key)selectedRef.current?.scrollIntoView({block:"start",behavior:"smooth"});},[key]);
 useEffect(()=>{if(editor)editorRef.current?.scrollIntoView({block:"start",behavior:"smooth"});},[!!editor]);
 async function save(e){
  e.preventDefault();if(!selected||busy||!canEdit)return;
  setBusy(true);setError("");setNotice("");
  try{
   const naziv=draft.naziv.trim(),kolicina=Number(draft.kolicina);
   if(!naziv||!Number.isFinite(kolicina)||kolicina<=0||(["kom","par","komplet"].includes(draft.jedinica)&&!Number.isInteger(kolicina)))throw Error("Unesi naziv i ispravnu pozitivnu količinu.");
   if(draft.serijski&&(kolicina!==1||draft.jedinica!=="kom"))throw Error("Serijski broj pripada jednoj stavci.");
   await onSave({...draft,naziv,kolicina,...locationValues(selected,position)});
   setNotice("Spremljeno: "+naziv);setDraft(empty());setManualCategory(false);nameRef.current?.focus();
  }catch(e){setError(e.message);}finally{setBusy(false);}
 }
 async function saveConfig(e){
  e.preventDefault();if(busy||!canEdit)return;setBusy(true);setError("");
  try{
   const payload=locationPayload(editor.name,editor.vehicleId,editor.positions.split("\n"));
   if(options.some(o=>o.vehicleId===payload.vehicleId&&o.name.toLocaleLowerCase("hr")===payload.name.toLocaleLowerCase("hr")&&o.key!==editor.key))throw Error("Lokacija s tim nazivom već postoji. Odaberi je za uređivanje.");
   await onLocation(payload);if(editor.id&&editor.originalName.toLocaleLowerCase("hr")!==payload.name.toLocaleLowerCase("hr"))await onRemoveLocation(editor);
   setEditor(null);setNotice("Lokacija je spremljena.");
  }catch(e){setError(e.message);}finally{setBusy(false);}
 }
 const openEdit=o=>{setError("");setEditor(o?{...o,originalName:o.name,positions:o.positions.join("\n"),locked:!canDelete||o.vehicleId||items.some(a=>assetLocationKey(a)===o.key)}:{name:"",vehicleId:"",positions:"",locked:false});};
 return <section className="inv-quick">
  <div className="inv-quick-panel"><div className="inv-quick-head"><div><h3>Lokacije opreme</h3><p>Odaberi gdje upravo radiš inventuru.</p></div>{canEdit&&<button type="button" onClick={()=>openEdit(null)}>+ Lokacija</button>}</div>
   <div className="inv-location-grid">{options.map(o=><button type="button" key={o.key} aria-pressed={key===o.key} className={"inv-location-card "+(key===o.key?"selected":"")} onClick={()=>select(o)}><FireTrackIcon name={o.vehicleId?"truck":"building"} size={24}/><strong>{o.label}</strong><small>{items.filter(a=>assetLocationKey(a)===o.key).length} stavki · {o.positions.length} pozicija</small></button>)}</div>
  </div>
  {selected&&<div className="inv-quick-panel" ref={selectedRef}><div className="inv-quick-head"><div><h3>{selected.label}</h3><p>Podlokacija i pozicija opreme</p></div>{canEdit&&<button type="button" className="btn-secondary" onClick={()=>openEdit(selected)}>Uredi pozicije</button>}</div>
   <div className="inv-position-grid"><button type="button" className={"btn-secondary "+(!position?"selected":"")} onClick={()=>setPosition("")}>Bez odabrane pozicije</button>{selected.positions.map(p=><button type="button" className={"btn-secondary "+(position===p?"selected":"")} key={p} onClick={()=>setPosition(p)}>{p}</button>)}</div>
   {canEdit&&<form onSubmit={save} className="inv-quick-form"><h3>Brzi unos{position?" · "+position:""}</h3>
    <InventoryNameInput inputRef={nameRef} value={draft.naziv} catalog={nameCatalog} onChange={changeName} onSelect={option=>changeName(option.name,option)}/>
    <label>Kategorija<select value={draft.kategorija} onChange={e=>changeCategory(e.target.value)}>{categories.map(c=><option key={c}>{c}</option>)}</select></label>
    <div className="inv-quick-pair"><label>Količina *<input inputMode="decimal" type="number" step="any" min="0.000001" required value={draft.kolicina} onChange={e=>put("kolicina",e.target.value)}/></label><label>Jedinica<select value={draft.jedinica} onChange={e=>put("jedinica",e.target.value)}>{["kom","par","komplet","m","l","kg"].map(x=><option key={x}>{x}</option>)}</select></label></div>
    <label>Inventarni broj<select value={draft.numberMode} onChange={e=>put("numberMode",e.target.value)}><option value="later">Dodijeli kasnije</option><option value="manual">Upiši postojeći broj</option><option value="auto">Generiraj broj</option></select></label>
    {draft.numberMode==="manual"&&<label>Broj<input required value={draft.numberInput} maxLength={40} onChange={e=>put("numberInput",e.target.value)}/></label>}
    {draft.numberMode==="auto"&&<small>Predložena oznaka: <strong>{nextInventoryNumber(draft.kategorija,counters,prefixes)}</strong> · prema postavkama DVD-a</small>}
    <details><summary>Dodatni podaci (neobavezno)</summary><div className="inv-quick-extra">
     {[["proizvodac","Marka / proizvođač"],["model","Model"],["serijski","Serijski broj"],["datumNabave","Datum nabave"],["napomena","Napomena"]].map(([k,l])=><label key={k}>{l}<input type={k==="datumNabave"?"date":"text"} value={draft[k]} onChange={e=>put(k,e.target.value)}/></label>)}
    </div></details><button className="inv-quick-save" disabled={busy} type="submit">{busy?"Spremanje…":"Spremi i dodaj sljedeću"}</button>
   </form>}
   <h3>Oprema na lokaciji ({rows.length})</h3>{rows.length?rows.map(a=><button type="button" key={a.id} className="inv-quick-row" onClick={()=>onDetails(a.id)}><span><strong>{a.naziv}</strong><small>{a.inv||"Bez inv. broja"}{a.podlokacija?" · "+a.podlokacija:""}</small></span><b>{a.kolicina} {a.jedinica}</b><FireTrackIcon name="chevron"/></button>):<p>Još nema opreme na odabranoj lokaciji.</p>}
  </div>}
  {editor&&<div className="inv-quick-panel" ref={editorRef}><form onSubmit={saveConfig} className="inv-quick-form"><div className="inv-quick-head"><h3>{editor.originalName?"Uredi lokaciju":"Nova lokacija"}</h3><button type="button" className="btn-secondary" onClick={()=>setEditor(null)}>Zatvori</button></div><label>Naziv lokacije<input required maxLength={100} disabled={!!editor.locked} value={editor.name==="Vozila"?editor.label:editor.name} onChange={e=>setEditor({...editor,name:e.target.value})}/></label>
   {editor.locked&&!editor.vehicleId&&<small>Za promjenu naziva korištene lokacije prvo napravi novu i premjesti opremu.</small>}
   <label>Podlokacije (svaka u svojem retku)<textarea rows={5} value={editor.positions} placeholder={"Boks 1 desno\nBoks 2 lijevo\nPolica 3"} onChange={e=>setEditor({...editor,positions:e.target.value})}/></label>
   <button type="submit" disabled={busy}>Spremi lokaciju</button>
   {canDelete&&editor.id&&!editor.locked&&<button type="button" className="btn-danger" disabled={busy} onClick={async()=>{if(!window.confirm("Ukloniti ovu praznu lokaciju?"))return;setBusy(true);try{await onRemoveLocation(editor);setEditor(null);setNotice("Lokacija uklonjena.");}catch(e){setError(e.message);}finally{setBusy(false);}}}>Ukloni praznu lokaciju</button>}
  </form></div>}
  {error&&<p role="alert" className="inv-error">{error}</p>}{notice&&<p role="status" className="inv-quick-notice">{notice}</p>}
 </section>;
}
