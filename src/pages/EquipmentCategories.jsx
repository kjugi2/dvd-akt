import {useEffect,useState} from "react";
import {Link} from "react-router-dom";
import useActiveOrg from "../hooks/useActiveOrg";
import {db} from "../lib/firebase";
import {observeAssets,observeCounters,observeNumberingSettings,changeInventoryCategory} from "../services/inventar.js";
import {activeInventoryCategories,categoryPlan,DEFAULT_INVENTORY_PREFIXES,nextInventoryNumber} from "./inventoryNumbering.js";
import FireTrackIcon from "../components/FireTrackIcon";
import "./InventuraUI.css";
import "./SuperAdmin.css";

export default function EquipmentCategories(){
  const session=useActiveOrg();
  const canEdit=session.active&&(session.role==="admin"||session.role==="superadmin");
  const [settings,setSettings]=useState({prefixes:{...DEFAULT_INVENTORY_PREFIXES},hidden:[],updatedAt:null});
  const [assets,setAssets]=useState([]),[counters,setCounters]=useState({});
  const [ready,setReady]=useState({}),[error,setError]=useState(""),[notice,setNotice]=useState("");
  const [editor,setEditor]=useState(null),[busy,setBusy]=useState(false);
  useEffect(()=>{
    setReady({});setError("");setNotice("");setEditor(null);
    const scope=session.orgId;if(!scope)return;
    const fail=e=>setError("Učitavanje nije uspjelo: "+e.message);
    const done=(key,fn)=>value=>{fn(value);setReady(old=>({...old,[key]:true}));};
    const stops=[observeAssets(db,scope,done("assets",setAssets),fail),observeCounters(db,scope,done("counters",setCounters),fail),observeNumberingSettings(db,scope,done("settings",setSettings),fail)];
    return()=>stops.forEach(stop=>stop());
  },[session.orgId,session.user?.uid]);
  const loaded=ready.assets&&ready.settings&&ready.counters;
  const active=activeInventoryCategories(settings);
  const names=Object.keys(settings.prefixes).sort((a,b)=>a.localeCompare(b,"hr"));
  const count=name=>assets.filter(a=>a.kategorija===name).length;
  function open(action,name=""){
    setError("");setNotice("");
    setEditor({action,name,target:"",prefix:""});
  }
  async function submit(event){
    event.preventDefault();if(!canEdit||!loaded||!editor||busy)return;
    const {action,name,target,prefix}=editor;
    setError("");setNotice("");
    try{
      const plan=categoryPlan(settings,action,name,target,prefix);
      if(action==="hide"&&count(name)&&!plan.moveTo)throw Error("Odaberi kategoriju u koju ćeš premjestiti postojeću opremu.");
      if((action==="hide"||action==="rename"||action==="move")&&!window.confirm("Potvrditi izmjenu kategorije? Oprema, inventarni brojevi, QR oznake i povijesni zapisi neće se brisati."))return;
      setBusy(true);
      const moved=await changeInventoryCategory(db,session.orgId,session.user.uid,settings,action,name,target,prefix);
      setEditor(null);setNotice("Kategorija je spremljena."+(moved?" Premješteno stavki: "+moved+".":""));
    }catch(e){setError(e.message);}finally{setBusy(false);}
  }
  const actionTitle={add:"Nova kategorija",rename:"Preimenuj kategoriju",hide:"Ukloni / sakrij kategoriju",restore:"Vrati kategoriju",move:"Premjesti preostalu opremu"};
  return <main className="sa-page">
    <header className="sa-heading"><div><h2>Kategorija opreme</h2><p>Kategorije inventara i njihove serije inventarnih brojeva za ovo društvo.</p></div>{canEdit&&<button className="sa-button sa-primary" onClick={()=>open("add")} disabled={!loaded||busy}><FireTrackIcon name="plus"/> Dodaj kategoriju</button>}</header>
    <div><Link className="sa-button" to={`/app/${session.orgId}/inventura?numeriranje=1`}><FireTrackIcon name="settings"/> Inventarni brojevi</Link></div>
    {error&&<div className="sa-notice sa-red" role="alert">{error}</div>}
    {notice&&<div className="sa-notice sa-green" role="status">{notice}</div>}
    {editor&&<form className="sa-panel sa-create" onSubmit={submit}>
      <div className="sa-panel-head"><h3>{actionTitle[editor.action]}{editor.name?" – "+editor.name:""}</h3></div>
      {["add","rename"].includes(editor.action)&&<label className="sa-field"><span>Naziv kategorije</span><input autoFocus required maxLength={80} value={editor.target} onChange={e=>setEditor(old=>({...old,target:e.target.value}))} disabled={busy}/></label>}
      {editor.action==="add"&&<label className="sa-field"><span>Prefiks inventarnog broja (prazno = samo broj)</span><input maxLength={9} value={editor.prefix} onChange={e=>setEditor(old=>({...old,prefix:e.target.value.toUpperCase()}))} disabled={busy}/></label>}
      {editor.action==="rename"&&<p className="sa-help">Nova kategorija preuzima prefiks stare kategorije i premješta postojeće stavke. Stare oznake se ne mijenjaju.</p>}
      {["hide","move"].includes(editor.action)&&<label className="sa-field"><span>Premjesti postojeću opremu u ({count(editor.name)} stavki)</span><select value={editor.target} required={count(editor.name)>0||editor.action==="move"} onChange={e=>setEditor(old=>({...old,target:e.target.value}))} disabled={busy}><option value="">Odaberi kategoriju</option>{active.filter(x=>x!==editor.name).map(name=><option key={name}>{name}</option>)}</select></label>}
      {editor.action==="hide"&&<p className="sa-help">Kategorija će biti skrivena iz novog unosa, ali se ne briše iz povijesti.</p>}
      {editor.action==="restore"&&<p className="sa-help">Kategorija će ponovno biti dostupna za unos opreme.</p>}
      <div className="sa-actions"><button type="button" className="sa-button" onClick={()=>setEditor(null)} disabled={busy}>Odustani</button><button type="submit" className="sa-button sa-primary" disabled={busy}>{busy?"Spremanje…":"Potvrdi"}</button></div>
    </form>}
    <section className="sa-panel">
      <div className="sa-panel-head"><h3>Kategorije opreme</h3><span>{loaded?active.length+" aktivnih · "+settings.hidden.length+" skrivenih":""}</span></div>
      {!loaded?<div className="sa-empty">Učitavanje kategorija…</div>:<div className="sa-list">{names.map(name=>{
        const hidden=settings.hidden.includes(name);
        return <article className="sa-row sa-org-row" key={name}><div className="sa-identity"><div className="sa-identity-icon"><FireTrackIcon name="equipment"/></div><div><strong>{name}</strong><small>{count(name)} stavki · {settings.prefixes[name]||"Bez prefiksa"}{!hidden?" · primjer: "+nextInventoryNumber(name,counters,settings.prefixes):""}</small></div></div><span className={"sa-status "+(hidden?"sa-red":"sa-green")}>{hidden?"Skrivena":"Aktivna"}</span><div className="sa-actions">
        {canEdit&&(hidden?<><button className="sa-button" onClick={()=>open("restore",name)} disabled={busy}>Vrati</button>{count(name)>0&&<button className="sa-button" onClick={()=>open("move",name)} disabled={busy}>Premjesti</button>}</>:<><button className="sa-button" onClick={()=>open("rename",name)} disabled={busy}>Preimenuj</button><button className="sa-button sa-danger" onClick={()=>open("hide",name)} disabled={busy||active.length===1}>Ukloni / sakrij</button></>)}</div></article>;
      })}</div>}
    </section>
  </main>;
}
