import {useId,useState} from "react";
import FireTrackIcon,{MODULE_ICONS} from "./FireTrackIcon";
import {MODULES,NAV_GROUPS,LEVELS,LABELS,preset,availableModules} from "../pages/permissionsUtils";

import {moduleEnabled,YOUTH_LABELS} from "../pages/orgMode";
const SPECIAL={id:"special",label:"Posebne dozvole",icon:"shield",keys:["lijecnicki"]};
const GROUPS=[...NAV_GROUPS,SPECIAL];
const SHORT_LEVELS=["Bez pristupa","Pregled","Uređivanje","Puna prava"];
const GROUP_ICONS={terminal:"monitor",communication:"megaphone",society:"settings",calendar:"calendar",events:"calendar",vehicles:"truck",members:"users",equipment:"equipment",planning:"clipboard",hydrants:"pin",reports:"chart",special:"shield"};
const HELP={
 clanovi:"Uvid uključuje osobne podatke, OIB i datume liječničkih.",
 prijedlozi:"Razina 2: predaja i uređivanje vlastitih novih prijedloga. Razina 3: obrada svih prijedloga i pretvaranje u zadatke uz ovlast Zadaci.",
 zadaci:"Razina 1: pregled; razina 2: dodavanje, raspodjela i izvršenje zadataka. Za dodjelu članovima potreban je pregled Članova.",
 popisOpreme:"Karton i QR pregled; radnje ovise o dozvolama povezanih evidencija.",
 podmladak:"Pregled podmlatka; unos podataka ovisi o pravima Članova i Događaja.",
 kilometraza:"Samostalna ovlast; potreban je pregled Vozila.",
 odrzavanjeVozila:"Samostalna ovlast; potreban je pregled Vozila.",
 lijecnicki:"Samo datumi pregleda i isteka; potreban uvid u Članove.",
};
const PRESETS=[["none","Bez prava","key"],["viewer","Pregled svega","list"],["secretary","Tajnik – liječnički","heart"],["operator","Operativa","truck"]];
const count=(permissions,keys)=>keys.filter(key=>(key==="lijecnicki"?permissions[key]>=2:permissions[key]>=1)).length;
function PermissionChoice({name,value,onChange,disabled,special=false,labels=LABELS}){
 const radioName=useId(),labelId=useId();
 const options=special?[0,2]:[0,1,2,3];
 const current=special?(value>=2?2:0):value;
 return <div className="perm-choice" role="group" aria-labelledby={labelId}>
   <span id={labelId} className="perm-sr-only">{labels[name]}</span>
   {options.map(level=><label key={level} data-level={level} className={current===level?"is-selected":""}>
     <input type="radio" name={radioName} checked={current===level} disabled={disabled} onChange={()=>onChange(level)} aria-label={labels[name]+": "+(special?(level?"Dopušteno":"Nije dopušteno"):LEVELS[level])}/>
     <span title={special?(level?"Dopušteno":"Nije dopušteno"):LEVELS[level]}>{special?(level?"Dopušteno":"Nije dopušteno"):SHORT_LEVELS[level]}</span>
   </label>)}
 </div>;
}
export default function PermissionEditor({permissions,grant,groupGrant,applyPreset,busy=false,orgType}){
 const groups=GROUPS.map(g=>({...g,label:orgType==="youth"&&g.id==="events"?"Aktivnosti":g.label,keys:g.keys.filter(k=>moduleEnabled(orgType,k))})).filter(g=>g.keys.length);
 const modules=availableModules(orgType),labels=orgType==="youth"?{...LABELS,...YOUTH_LABELS}:LABELS;
 const presets=orgType==="youth"?[...PRESETS.slice(0,2),["leader","Voditelj","users"],["mentor","Mentor","users"],["assistant","Pomoćnik mentora","user"]]:PRESETS;
 const [active,setActive]=useState(()=>groups.find(g=>count(permissions,g.keys)>0)?.id||"events");
 const group=groups.find(g=>g.id===active)||groups[0];
 const total=modules.filter(([key])=>permissions[key]>=1).length;
 const editable=modules.filter(([key])=>permissions[key]>=2).length;
 const removable=modules.filter(([key])=>permissions[key]>=3).length;
 const special=group.id==="special";
 const mixed=group.keys.every(key=>permissions[key]===permissions[group.keys[0]])?String(permissions[group.keys[0]]):"mixed";
 return <section className="perm-editor" aria-label="Odabir dozvola">
   <div className="perm-editor-title"><div><h3>Dozvole po modulima</h3><p className="perm-help">Odaberi grupu i razinu pristupa svakom modulu.</p></div><div className="perm-editor-stats" aria-label="Sažetak odabranih dozvola">
     <div><strong>{total}<small>/{modules.length}</small></strong><span>Dostupno</span></div>
     <div><strong>{editable}</strong><span>Uređivanje</span></div>
     <div><strong>{removable}</strong><span>Puna prava</span></div>
   </div></div>
   <div className="perm-editor-presets"><span>Brzi predlošci</span><div>{presets.map(([id,label,icon])=><button type="button" className="perm-quiet" key={id} disabled={busy} onClick={()=>applyPreset(preset(id,orgType))}><FireTrackIcon name={icon} size={16}/>{label}</button>)}</div></div>
   <div className="perm-editor-workspace">
     <nav className="perm-editor-nav" aria-label="Grupe dozvola">{groups.map(g=>{
       const enabled=count(permissions,g.keys);
       return <button type="button" key={g.id} aria-pressed={active===g.id} onClick={()=>setActive(g.id)}><FireTrackIcon name={GROUP_ICONS[g.id]||"list"} size={19}/><span>{g.label}</span><small className={enabled?"is-granted":""}>{enabled}/{g.keys.length}</small></button>;
     })}</nav>
     <label className="perm-editor-mobile-select">Grupa dozvola<select value={active} onChange={e=>setActive(e.target.value)}>{groups.map(g=><option key={g.id} value={g.id}>{g.label} ({count(permissions,g.keys)}/{g.keys.length})</option>)}</select></label>
     <div className="perm-editor-content">
       <header className="perm-editor-group-head"><div className="perm-editor-group-title"><span className="perm-editor-group-icon"><FireTrackIcon name={GROUP_ICONS[group.id]||"list"} size={23}/></span><div><h4>{group.label}</h4><small>{count(permissions,group.keys)} od {group.keys.length} dostupnih</small></div></div>
       {!special&&<label className="perm-editor-bulk">Svima u grupi<select aria-label={"Dodijeli pravo cijeloj grupi: "+group.label} disabled={busy} value={mixed} onChange={e=>{if(e.target.value!=="mixed")groupGrant(group.keys,Number(e.target.value));}}><option value="mixed" disabled>Različite dozvole</option>{LEVELS.map((label,i)=><option key={i} value={i}>{label}</option>)}</select></label>}</header>
       <div className="perm-editor-rows">{group.keys.map(key=><div key={key} className="perm-editor-row"><div className="perm-editor-module"><FireTrackIcon name={MODULE_ICONS[key]||(key==="lijecnicki"?"heart":"monitor")} size={20}/><div><strong>{labels[key]}</strong>{orgType!=="youth"&&HELP[key]&&<p>{HELP[key]}</p>}</div></div><PermissionChoice name={key} value={permissions[key]} onChange={value=>grant(key,value)} disabled={busy} special={special} labels={labels}/></div>)}</div>
       {!special&&<p className="perm-editor-legend"><strong>Uređivanje</strong> uključuje unos i izmjene. <strong>Puna prava</strong> uključuju i brisanje gdje je ono dostupno, u granicama postojećih ovlasti.</p>}
     </div>
   </div>
 </section>;
}
