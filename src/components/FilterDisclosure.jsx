import {useId,useState} from "react";
import "./FilterDisclosure.css";

export default function FilterDisclosure({active=0,onClear,children}){
  const [open,setOpen]=useState(false),id=useId();
  return <div className="ft-filter-disclosure">
    <div className="ft-filter-bar">
      <button type="button" className="ft-filter-toggle" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(v=>!v)}>
        <span aria-hidden="true">☷</span> {open?"Sakrij filtre":"Prikaži filtre"} {active>0&&<b>{active}</b>}<span aria-hidden="true">{open?"▴":"▾"}</span>
      </button>
      {active>0&&<button type="button" className="ft-filter-reset" onClick={onClear}>Očisti filtre</button>}
    </div>
    <div id={id} hidden={!open}>{children}</div>
  </div>;
}
