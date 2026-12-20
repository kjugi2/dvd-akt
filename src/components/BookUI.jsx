import {useEffect,useRef,useState} from "react";
import {assetLocation,inventoryNumber,rowSearch,qtyLabel,vehicleName,memberName} from "../pages/evidencijaUtils";

export function BookModal({title,description,close,submit,error,busy,children,saveLabel="Spremi",wide=false,disableSave=false}){
  const ref=useRef(null),live=useRef({close,busy});
  live.current={close,busy};
  useEffect(()=>{
    const previous=document.activeElement;
    ref.current?.querySelector("input,select,textarea,button:not(:disabled)")?.focus();
    const key=e=>{
      if(e.key==="Escape"&&!e.defaultPrevented&&!live.current.busy)live.current.close();
      if(e.key==="Tab"){
        const els=[...ref.current.querySelectorAll("button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href]")];
        if(e.shiftKey&&document.activeElement===els[0]){e.preventDefault();els.at(-1)?.focus();}
        else if(!e.shiftKey&&document.activeElement===els.at(-1)){e.preventDefault();els[0]?.focus();}
      }
    };
    document.addEventListener("keydown",key);
    return()=>{document.removeEventListener("keydown",key);if(previous?.isConnected)previous.focus();};
  },[]);
  return <div className="bk-overlay" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)close();}}>
    <form className={"bk-modal"+(wide?" bk-modal-wide":"")} ref={ref} role="dialog" aria-modal="true" aria-label={title} onSubmit={e=>{if(busy||disableSave){e.preventDefault();return;}submit?.(e);}}>
      <header className="bk-modal-header"><div><h3>{title}</h3>{description&&<p>{description}</p>}</div><button type="button" className="bk-quiet bk-close" onClick={close} disabled={busy} aria-label="Zatvori">×</button></header>
      <div className="bk-modal-body">{children}{error&&<div className="bk-error" role="alert">{error}</div>}</div>
      <footer className="bk-modal-footer"><button type="button" className="bk-quiet" onClick={close} disabled={busy}>Odustani</button><button type="submit" className="bk-primary" disabled={busy||disableSave}>{busy?"Spremanje…":saveLabel}</button></footer>
    </form>
  </div>;
}
export function Field({label,required,wide,children}){return <label className={"bk-field"+(wide?" bk-wide":"")}><span>{label}{required&&<b> *</b>}</span>{children}</label>;}
export function Section({title,children}){return <section className="bk-section"><h4>{title}</h4>{children}</section>;}
export function Stats({stats}){return <div className="bk-stats">{stats.map(s=><div className={"bk-stat bk-stat-"+(s.tone||"neutral")} key={s.label}><span><i/>{s.label}</span><strong>{s.value}</strong>{s.hint&&<small>{s.hint}</small>}</div>)}</div>;}
export function Badge({tone="neutral",children}){return <span className={"bk-badge bk-"+tone}>{children}</span>;}
export function Empty({title,children,action}){return <div className="bk-empty"><strong>{title}</strong>{children&&<p>{children}</p>}{action}</div>;}
export function MemberSelect({members,value,onChange,required=false,legacy,disabled=false}){
  return <select value={value} onChange={e=>onChange(e.target.value)} required={required} disabled={disabled}>
    <option value="">{legacy?legacy:"Odaberi člana…"}</option>
    {value&&!members.some(m=>m.id===value)&&<option value={value}>{legacy||"Član nije u evidenciji"}</option>}
    {members.slice().sort((a,b)=>memberName(a).localeCompare(memberName(b),"hr")).map(c=><option key={c.id} value={c.id}>{memberName(c)}{c.uloga?" · "+c.uloga:""}</option>)}
  </select>;
}
export function VehicleSelect({vehicles,value,onChange,required=false,disabled=false,placeholder="Bez vozila"}){
  return <select value={value} onChange={e=>onChange(e.target.value)} required={required} disabled={disabled}>
    <option value="">{placeholder}</option>{value&&!vehicles.some(v=>v.id===value)&&<option value={value}>Vozilo nije dostupno</option>}
    {vehicles.map(v=><option key={v.id} value={v.id}>{vehicleName(v)}</option>)}
  </select>;
}
export function EquipmentSelect({items,value,onChange,vehicles,disabled=false,showAvailable=false}){
  const [query,setQuery]=useState("");
  const filtered=items.filter(item=>item.id===value||rowSearch(query,[item.inv||inventoryNumber(item),item.naziv,item.kategorija,item.row?.kategorija,assetLocation(item.row||item,vehicles)]));
  const selected=items.find(r=>r.id===value);
  return <div className="bk-picker">
    <input type="search" aria-label="Pretraži opremu" placeholder="Pretraži naziv ili inventarni broj…" value={query} onChange={e=>setQuery(e.target.value)} disabled={disabled}/>
    <select aria-label="Odaberi opremu" required value={value} onChange={e=>onChange(e.target.value)} disabled={disabled}>
      <option value="">Odaberi opremu…</option>
      {value&&!selected&&<option value={value}>Stavka nije dostupna</option>}
      {filtered.map(item=><option key={item.id} value={item.id} disabled={(item.selectable===false||(showAvailable&&item.available<=0))&&item.id!==value}>{item.inv||inventoryNumber(item)||"Bez inv. broja"} — {item.naziv}{showAvailable?` · dostupno ${qtyLabel(Math.max(0,item.available))} ${item.unit}`:item.kategorija?" · "+item.kategorija:""}</option>)}
    </select>
    {selected&&<div className="bk-picker-preview"><strong>{selected.inv||inventoryNumber(selected)||"Bez broja"} · {selected.naziv}</strong><span>{assetLocation(selected.row||selected,vehicles)||selected.row?.kategorija||selected.kategorija||"Ručna evidencija"}</span>{showAvailable&&<span>Dostupno: {qtyLabel(Math.max(0,selected.available))} {selected.unit}</span>}</div>}
  </div>;
}
