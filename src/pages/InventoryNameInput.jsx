import {useId,useMemo,useRef,useState} from "react";
import {matchEquipmentNames} from "./inventoryNameSuggestions.js";

export default function InventoryNameInput({value,catalog,onChange,onSelect,inputRef,autoFocus=false,className=""}){
 const id=useId(),listId=id+"-matches",localRef=useRef(null),ref=inputRef||localRef;
 const [open,setOpen]=useState(false),[active,setActive]=useState(-1);
 const matches=useMemo(()=>matchEquipmentNames(catalog,value).slice(0,6),[catalog,value]);
 const expanded=open&&matches.length>0,highlight=active>=0&&active<matches.length?active:-1;
 function choose(option){
  onSelect(option);setOpen(false);setActive(-1);
 }
 function keyDown(e){
  if(e.nativeEvent.isComposing)return;
  if((e.key==="ArrowDown"||e.key==="ArrowUp")&&matches.length){
   e.preventDefault();setOpen(true);
   setActive(i=>e.key==="ArrowDown"?(i+1)%matches.length:(i<=0?matches.length-1:i-1));
  }else if(e.key==="Enter"&&expanded&&highlight>=0){
   e.preventDefault();choose(matches[highlight]);
  }else if(e.key==="Escape"&&expanded){
   e.preventDefault();e.stopPropagation();setOpen(false);setActive(-1);
  }
 }
 return <div className={"inv-name-entry "+className}>
  <label htmlFor={id}>Naziv opreme *</label>
  <input id={id} ref={ref} type="text" required autoFocus={autoFocus} value={value}
   placeholder="npr. Tlačna cijev C52" autoComplete="off" role="combobox"
   aria-autocomplete="list" aria-expanded={expanded} aria-controls={expanded?listId:undefined}
   aria-activedescendant={expanded&&highlight>=0?listId+"-"+highlight:undefined}
   onChange={e=>{onChange(e.target.value);setOpen(true);setActive(-1);}}
   onFocus={()=>setOpen(true)} onBlur={()=>{setOpen(false);setActive(-1);}} onKeyDown={keyDown}/>
  {expanded&&<div className="inv-name-suggestions" id={listId} role="listbox" aria-label="Prijedlozi iz inventara DVD-a">
   {matches.map((option,i)=><button type="button" className="inv-name-option" role="option"
    aria-selected={highlight===i} id={listId+"-"+i} key={JSON.stringify([option.normalized,option.category])}
    tabIndex={-1} onPointerDown={e=>e.preventDefault()} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(option)}>
    <strong>{option.name}</strong>{option.category&&<small>{option.category}</small>}
   </button>)}
  </div>}
 </div>;
}
