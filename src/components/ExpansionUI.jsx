import {useState,useRef} from "react";
import {Link} from "react-router-dom";
import useActiveOrg from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import {db} from "../lib/firebase";
import {mayEdit,mayDelete,mayView} from "../pages/permissionsUtils";
import {createExpansionService} from "../services/expansion";
import {compressPhoto} from "../services/interventionPhotos";
import {formatCalendarDate} from "../pages/calendarDates";
import {Field,BookModal,Stats,Badge,Empty} from "./BookUI";
import "../pages/Evidencije.css";
import "../pages/ExpansionUI.css";
export {Field,BookModal,Stats,Badge,Empty};
export const service=createExpansionService(db);
export const day=formatCalendarDate;
export const dt=v=>v?day(v.slice(0,10))+" "+v.slice(11,16):"—";
export const money=c=>c==null?"—":(c/100).toLocaleString("hr",{style:"currency",currency:"EUR"});
export const num=n=>n==null?"—":Number(n).toLocaleString("hr",{maximumFractionDigits:3});
export const label=p=>[p?.ime,p?.prezime].filter(Boolean).join(" ");
export function useExpansion(module,names){
 const session=useActiveOrg(),{orgId,orgName,user}=session;
 const {data,readyBy,error,ready}=useBookData(orgId,names);
 const [busy,setBusy]=useState(false),[problem,setProblem]=useState(""),[message,setMessage]=useState("");
 const lock=useRef(false);
 const perform=async(fn,success="Spremljeno.",done)=>{
  if(lock.current)return;lock.current=true;setBusy(true);setProblem("");setMessage("");
  try{const result=await fn();setMessage(success);done?.(result);return result;}catch(e){setProblem(e?.message||"Spremanje nije uspjelo.");}finally{lock.current=false;setBusy(false);}
 };
 return {session,orgId,orgName,uid:user?.uid,data,readyBy,ready,error,busy,problem,message,setProblem,setMessage,perform,canEdit:mayEdit(session,module),canDelete:mayDelete(session,module),canView:key=>mayView(session,key),route:(path,params={})=>"/app/"+encodeURIComponent(orgId)+"/"+path+(Object.keys(params).length?"?"+new URLSearchParams(params):"")};
}
export function Page({title,subtitle,ctx,action,children}){return <div className="ft-books fx-page"><header className="bk-header"><div><h2>{title}</h2><p>{subtitle}</p></div>{action}</header>{ctx.error&&<div className="bk-error" role="alert">{ctx.error}</div>}{ctx.problem&&<div className="bk-error" role="alert">{ctx.problem}</div>}{ctx.message&&<div className="fx-success" role="status">{ctx.message}</div>}{children}</div>;}
export function Panel({title,action,children,className=""}){return <section className={"bk-panel fx-panel "+className}><div className="fx-panel-head"><h3>{title}</h3>{action}</div>{children}</section>;}
export function Input({form,set,name,...props}){return <input {...props} value={form[name]??""} onChange={e=>set(f=>({...f,[name]:e.target.value}))}/>;}
export function Select({form,set,name,options,placeholder="Odaberi…",...props}){return <select {...props} value={form[name]??""} onChange={e=>set(f=>({...f,[name]:e.target.value}))}>{placeholder!==null&&<option value="">{placeholder}</option>}{options.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>;}
export function Check({form,set,name,children,disabled}){return <label className="fx-check"><input type="checkbox" checked={!!form[name]} disabled={disabled} onChange={e=>set(f=>({...f,[name]:e.target.checked}))}/>{children}</label>;}
export function Note({form,set,name="note",...props}){return <textarea rows={3} {...props} value={form[name]??""} onChange={e=>set(f=>({...f,[name]:e.target.value}))}/>;}
export function PhotoInput({form,set,name="photo",onError,disabled}){const [processing,setProcessing]=useState(false);const current=form[name];return <div className="fx-photo">{current?.dataUrl&&<img src={current.dataUrl} alt="Priložena fotografija"/>}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={disabled||processing} onChange={async e=>{const file=e.target.files?.[0];if(!file)return;setProcessing(true);try{const p=await compressPhoto(file);set(f=>({...f,[name]:p}));}catch(e){onError(e.message);}finally{setProcessing(false);}}}/>{current&&<button type="button" className="bk-quiet" onClick={()=>set(f=>({...f,[name]:null}))}>Ukloni fotografiju</button>}{processing&&<small>Obrada fotografije…</small>}</div>;}
export function EditActions({ctx,row,onEdit,onDelete}){return <div className="bk-actions">{ctx.canEdit&&onEdit&&<button type="button" className="bk-quiet" disabled={ctx.busy} onClick={()=>onEdit(row)}>Uredi</button>}{ctx.canDelete&&onDelete&&<button type="button" className="bk-danger" disabled={ctx.busy} onClick={()=>{if(window.confirm("Obrisati ovaj zapis?"))onDelete(row);}}>Obriši</button>}</div>;}
export async function exportPDF(ctx,title,sections,file){const {documentPDF}=await import("../services/expansionReport.js");documentPDF(ctx.orgName,title,sections,file);}
export function RouteButton({to,children}){return <Link className="fx-link" to={to}>{children}</Link>;}
export function DataTable({columns,rows,empty="Nema zapisa."}){return rows.length?<div className="fx-scroll"><table className="fx-table"><thead><tr>{columns.map(([key,title])=><th key={key}>{title}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.id}>{columns.map(([key,,render])=><td key={key}>{render?render(row):row[key]??"—"}</td>)}</tr>)}</tbody></table></div>:<Empty title={empty}/>;}
