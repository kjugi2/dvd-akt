import {useEffect,useRef,useState} from "react";
import FireTrackIcon from "../components/FireTrackIcon";
import {assetLocationKey,locationValues,locationKey,locationEditPlan} from "./inventoryLocations.js";
import {nextInventoryNumber} from "./inventoryNumbering.js";
import InventoryNameInput from "./InventoryNameInput";
import {updateEquipmentName} from "./inventoryNameSuggestions.js";

const empty=()=>({naziv:"",kolicina:"1",jedinica:"kom",kategorija:"Ostala oprema",numberMode:"later",numberInput:"",proizvodac:"",model:"",serijski:"",datumNabave:"",napomena:""});
export default function InventoryQuickEntry({prefixes,counters,options,items,categories,nameCatalog,canEdit,canDelete,onDetails,onSave,onLocation,onRemoveLocation}){
 const fallback=categories.includes("Ostala oprema")?"Ostala oprema":categories[0]||"";
 const [key,setKey]=useState(""),[position,setPosition]=useState(""),[draft,setDraft]=useState(()=>({...empty(),kategorija:fallback})),[editor,setEditor]=useState(null),[notice,setNotice]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [manualCategory,setManualCategory]=useState(false);
 const nameRef=useRef(null),editorRef=useRef(null),selectedRef=useRef(null),rowId=useRef(0),selected=options.find(o=>o.key===key)||null;
 const rows=items.filter(a=>assetLocationKey(a)===key&&(!position||a.podlokacija===position));
 const put=(k,v)=>setDraft(d=>({...d,[k]:v}));
 const changeName=(name,selected=null)=>{setDraft(d=>{const next=updateEquipmentName(d,name,nameCatalog,manualCategory,selected);return {...next,kategorija:categories.includes(next.kategorija)?next.kategorija:fallback};});if(selected?.category)setManualCategory(false);};
 useEffect(()=>{if(!categories.includes(draft.kategorija))setDraft(d=>({...d,kategorija:fallback}));},[categories,draft.kategorija,fallback]);
 const changeCategory=value=>{setManualCategory(true);put("kategorija",value);};
 const select=o=>{setKey(o.key);setPosition("");setError("");setNotice("");};
 useEffect(()=>{if(key)selectedRef.current?.scrollIntoView({block:"start",behavior:"smooth"});},[key]);
 useEffect(()=>{if(editor)editorRef.current?.scrollIntoView({block:"start",behavior:"smooth"});},[!!editor]);
 useEffect(()=>{if(position&&selected&&!selected.positions.includes(position))setPosition("");},[selected,position]);
 async function save(e){
  e.preventDefault();if(!selected||busy||editor||!canEdit)return;
  setBusy(true);setError("");setNotice("");
  try{
   const naziv=draft.naziv.trim(),kolicina=Number(draft.kolicina);
   if(!categories.includes(draft.kategorija))throw Error("Odaberi aktivnu kategoriju.");
   if(!naziv||!Number.isFinite(kolicina)||kolicina<=0||(["kom","par","komplet"].includes(draft.jedinica)&&!Number.isInteger(kolicina)))throw Error("Unesi naziv i ispravnu pozitivnu količinu.");
   if(draft.serijski&&(kolicina!==1||draft.jedinica!=="kom"))throw Error("Serijski broj pripada jednoj stavci.");
   await onSave({...draft,naziv,kolicina,...locationValues(selected,position)});
   setNotice("Spremljeno: "+naziv);setDraft({...empty(),kategorija:fallback});setManualCategory(false);nameRef.current?.focus();
  }catch(e){setError(e.message);}finally{setBusy(false);}
 }
 async function saveConfig(e){
  e.preventDefault();if(busy||!canEdit)return;setError("");setNotice("");
  try{
   const plan=locationEditPlan(editor.original,editor.name,editor.vehicleId,editor.rows,items);
   const targetKey=locationKey(plan.values.name,plan.values.vehicleId);
   if(options.some(o=>o.key===targetKey&&o.key!==editor.original?.key))throw Error("Lokacija s tim nazivom već postoji. Odaberi je za uređivanje.");
   if(plan.moves.length&&!window.confirm("Promjena utječe na "+plan.moves.length+" stavki opreme. Oprema će dobiti novu poziciju ili, ako je pozicija uklonjena, ostati na lokaciji bez pozicije. Inventarni brojevi i povijest ostaju sačuvani. Nastaviti?"))return;
   setBusy(true);
   const nextPosition=editor.original?.key===key?editor.rows.find(r=>r.original===position)?.name.trim()||"":"";
   await onLocation({original:editor.original,name:editor.name,vehicleId:editor.vehicleId,rows:editor.rows,approvedMoves:plan.moves});
   setKey(targetKey);setPosition(nextPosition);setEditor(null);setNotice("Lokacija i pozicije su spremljene.");
  }catch(e){setError(e.message);}finally{setBusy(false);}
 }
 const openEdit=o=>{setError("");setNotice("");setEditor({original:o||null,name:o?.name||"",vehicleId:o?.vehicleId||"",label:o?.label||"",
   rows:(o?.positions||[]).map(name=>({id:++rowId.current,original:name,name})),locked:!!o&&(!!o.vehicleId||!canDelete)});};
 const editPosition=(id,name)=>setEditor(old=>({...old,rows:old.rows.map(r=>r.id===id?{...r,name}:r)}));
 const addPosition=()=>{const id=++rowId.current;setEditor(old=>({...old,rows:[...old.rows,{id,original:null,name:""}]}));requestAnimationFrame(()=>editorRef.current?.querySelector('[data-position-id="'+id+'"]')?.focus());};
 const removePosition=id=>setEditor(old=>({...old,rows:old.rows.filter(r=>r.id!==id)}));
 const countAt=p=>p==null?0:items.filter(a=>assetLocationKey(a)===editor.original?.key&&a.podlokacija===p).length;
 const locationCount=editor?.original?items.filter(a=>assetLocationKey(a)===editor.original.key).length:0;
 async function deleteLocation(){
  if(!editor?.original||editor.vehicleId||!canDelete||busy||locationCount)return;
  if(!window.confirm("Ukloniti lokaciju „"+editor.original.label+"“ i njezine pozicije? Oprema se ne briše."))return;
  setBusy(true);setError("");try{await onRemoveLocation(editor.original);if(key===editor.original.key){setKey("");setPosition("");}setEditor(null);setNotice("Lokacija uklonjena.");}catch(e){setError(e.message);}finally{setBusy(false);}
 }
 return <section className="inv-quick">
  <div className="inv-quick-panel"><div className="inv-quick-head"><div><h3>Lokacije opreme</h3><p>Odaberi gdje upravo radiš inventuru.</p></div>{canEdit&&<button type="button" disabled={busy||!!editor} onClick={()=>openEdit(null)}>+ Lokacija</button>}</div>
   <div className="inv-location-grid">{options.map(o=><button type="button" key={o.key} aria-pressed={key===o.key} className={"inv-location-card "+(key===o.key?"selected":"")} disabled={busy||!!editor} onClick={()=>select(o)}><FireTrackIcon name={o.vehicleId?"truck":"building"} size={24}/><strong>{o.label}</strong><small>{items.filter(a=>assetLocationKey(a)===o.key).length} stavki · {o.positions.length} pozicija</small></button>)}</div>
  </div>
  {editor&&<div className="inv-quick-panel inv-location-editor" ref={editorRef}><form onSubmit={saveConfig} className="inv-quick-form">
   <div className="inv-quick-head"><h3>{editor.original?"Uredi lokaciju i pozicije":"Nova lokacija"}</h3><button type="button" className="btn-secondary" disabled={busy} onClick={()=>{setEditor(null);setError("");}}>Zatvori</button></div>
   <label>Naziv lokacije<input required maxLength={100} disabled={busy||editor.locked} value={editor.vehicleId?editor.label:editor.name} onChange={e=>setEditor(old=>({...old,name:e.target.value}))}/></label>
   {editor.vehicleId&&<small>Naziv vozila mijenja se u modulu Vozila.</small>}
   {editor.original&&!editor.vehicleId&&locationCount>0&&<small>Preimenovanje lokacije ažurira i nazive lokacije na {locationCount} stavki opreme.</small>}
   <div className="inv-quick-head"><h3>Pozicije ({editor.rows.length})</h3><button type="button" className="btn-secondary inv-add-position" onClick={addPosition} disabled={busy||editor.rows.length>=60}><FireTrackIcon name="plus" size={16}/> Dodaj poziciju</button></div>
   {!editor.rows.length&&<p>Nema pozicija. Dodaj policu, boks, ormarić ili drugu poziciju.</p>}
   <div className="inv-position-edit-list">
    {editor.rows.map((r,i)=><div className="inv-position-edit-row" key={r.id}>
      <div className="inv-position-edit-field"><input data-position-id={r.id} aria-label={"Naziv pozicije "+(i+1)} required maxLength={100} placeholder="npr. Boks 1 desno" value={r.name} disabled={busy} onChange={e=>editPosition(r.id,e.target.value)}/>
      {countAt(r.original)>0&&<small>{countAt(r.original)} stavki opreme</small>}</div>
      <button type="button" className="btn-danger inv-remove-position" aria-label={"Ukloni poziciju "+(r.name||i+1)} title="Ukloni poziciju" disabled={busy} onClick={()=>removePosition(r.id)}>✕</button>
    </div>)}
   </div>
   {editor.original&&<small>Preimenovanje ili uklanjanje zauzetih pozicija traži potvrdu prije premještanja opreme.</small>}
   <button type="submit" disabled={busy}>{busy?"Spremanje…":"Spremi lokaciju i pozicije"}</button>
   {canDelete&&editor.original&&!editor.vehicleId&&<><button type="button" className="btn-danger" disabled={busy||locationCount>0} onClick={deleteLocation}>Ukloni lokaciju</button>{locationCount>0&&<small>Za uklanjanje cijele lokacije prvo premjesti svu opremu na drugu lokaciju.</small>}</>}
   {error&&<p role="alert" className="inv-error">{error}</p>}
  </form></div>}
  {selected&&<div className="inv-quick-panel" ref={selectedRef}><div className="inv-quick-head"><div><h3>{selected.label}</h3><p>Podlokacija i pozicija opreme</p></div>{canEdit&&<button type="button" className="btn-secondary" disabled={busy||!!editor} onClick={()=>openEdit(selected)}>Uredi pozicije</button>}</div>
   <div className="inv-position-grid"><button type="button" className={"btn-secondary "+(!position?"selected":"")} onClick={()=>setPosition("")}>Bez odabrane pozicije</button>{selected.positions.map(p=><button type="button" className={"btn-secondary "+(position===p?"selected":"")} key={p} onClick={()=>setPosition(p)}>{p}</button>)}</div>
   {canEdit&&!editor&&<form onSubmit={save} className="inv-quick-form"><h3>Brzi unos{position?" · "+position:""}</h3>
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
  {error&&!editor&&<p role="alert" className="inv-error">{error}</p>}{notice&&<p role="status" className="inv-quick-notice">{notice}</p>}
 </section>;
}
