import {useEffect,useState} from "react";
import FireTrackIcon from "../components/FireTrackIcon";
import {DEFAULT_INVENTORY_PREFIXES,normalizePrefix,normalizeNumberingSettings,nextInventoryNumber,activeInventoryCategories} from "./inventoryNumbering.js";

const equalTime=(a,b)=>a===b||!!(a&&b&&a.isEqual(b));
export default function InventoryNumberingSettings({settings,counters,canEdit,onSave}){
 const [draft,setDraft]=useState(()=>({...settings.prefixes})),[base,setBase]=useState(settings.updatedAt);
 const [dirty,setDirty]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState(""),[common,setCommon]=useState("");
 const categories=activeInventoryCategories(settings);
 const changed=dirty&&!equalTime(base,settings.updatedAt);
 useEffect(()=>{if(!dirty&&!busy){setDraft({...settings.prefixes});setBase(settings.updatedAt);}},[settings,dirty,busy]);
 const apply=prefixes=>{setDraft(prefixes);setDirty(true);setError("");setNotice("");};
 function change(category,value){apply({...draft,[category]:value.toUpperCase()});}
 function reload(){setDraft({...settings.prefixes});setBase(settings.updatedAt);setDirty(false);setError("");setNotice("");}
 function useCommon(){
  try{const prefix=normalizePrefix(common);apply({...draft,...Object.fromEntries(categories.map(c=>[c,prefix]))});}
  catch(e){setError(e.message);}
 }
 async function save(e){
  e.preventDefault();if(!canEdit||busy||changed)return;
  setBusy(true);setError("");setNotice("");
  try{await onSave(draft,base);setDirty(false);setNotice("Postavke numeriranja spremljene.");}
  catch(e){setError(e.message);}finally{setBusy(false);}
 }
 function preview(category){
  try{const p=normalizePrefix(draft[category]);return nextInventoryNumber(category,counters,{...normalizeNumberingSettings(draft),[category]:p});}
  catch{return "Neispravan prefiks";}
 }
 return <section className="inv-quick inv-numbering">
  <form className="inv-quick-panel" onSubmit={save}>
   <div className="inv-quick-head"><div><h3><FireTrackIcon name="settings" size={18}/> Inventarni brojevi</h3><p>Postavke automatske dodjele oznaka za ovo društvo.</p></div>{canEdit&&<button type="button" className="btn-secondary" disabled={busy} onClick={()=>apply({...draft,...Object.fromEntries(categories.map(c=>[c,DEFAULT_INVENTORY_PREFIXES[c]??draft[c]]))})}>Vrati zadano</button>}</div>
   <div className="inv-numbering-info"><FireTrackIcon name="document" size={19}/><p>Upiši do 8 slova (A–Z), po želji s crticom na kraju. Prazno polje znači samo broj (001, 002…). Kategorije s istim prefiksom dijele jedan brojač. Postojeće oznake i QR kodovi se ne mijenjaju.</p></div>
   {canEdit&&<div className="inv-numbering-common"><label>Isti prefiks za sve kategorije<input value={common} onChange={e=>setCommon(e.target.value.toUpperCase())} placeholder="npr. DVD-" maxLength={9} disabled={busy}/></label><button type="button" className="btn-secondary" disabled={busy} onClick={useCommon}>Primijeni na sve</button></div>}
   <div className="inv-numbering-list">{categories.map(category=><div className="inv-numbering-row" key={category}><label>{category}<input aria-label={"Prefiks: "+category} value={draft[category]} maxLength={9} placeholder="Bez slova" onChange={e=>change(category,e.target.value)} disabled={!canEdit||busy}/></label><div className="inv-numbering-example"><small>Sljedeća oznaka*</small><strong>{preview(category)}</strong></div></div>)}</div>
   <small>* Prikaz je primjer; zauzete oznake se preskaču pri spremanju opreme.</small>
   {changed&&<div className="inv-error" role="alert">Postavke su izmijenjene na drugom uređaju. <button type="button" className="btn-secondary" onClick={reload}>Učitaj aktualne</button></div>}
   {error&&<div className="inv-error" role="alert">{error}</div>}
   {notice&&<p className="inv-quick-notice" role="status">{notice}</p>}
   {canEdit?<div className="inv-actions"><button type="submit" className="inv-quick-save" disabled={busy||!dirty||changed}>{busy?"Spremanje…":"Spremi postavke"}</button>{dirty&&<button type="button" className="btn-secondary" disabled={busy} onClick={reload}>Odustani</button>}</div>:<p>Za izmjenu postavki potrebna je dozvola za uređivanje inventure.</p>}
  </form>
 </section>;
}
