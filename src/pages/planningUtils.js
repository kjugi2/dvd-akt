import {normalizeCalendarDate} from "./calendarDates.js";
import {rowSearch,memberName} from "./evidencijaUtils.js";
import {mayEdit,mayDelete,mayView} from "./permissionsUtils.js";
export const CATEGORIES=["Nabava opreme","Radovi i održavanje","Organizacija i aktivnosti","Ostalo"];
export const PRIORITIES=["Nizak","Normalan","Visok","Hitno"];
export const PROPOSAL_STATUSES=["Novi","Prihvaćen","Odbijen","Povučen","U zadacima"];
export const TASK_STATUSES=["Za napraviti","U tijeku","Dovršeno","Otkazano"];
const text=(v,max,label,required=false)=>{
 const s=String(v??"").trim();
 if(s.length>max||required&&!s)throw Error("Provjeri "+label+".");
 return s;
};
const option=(v,options,label)=>{if(!options.includes(v))throw Error("Odaberi "+label+".");return v;};
export const planningCost=v=>{
 const s=String(v??"").trim().replace(",",".");if(!s)return null;
 if(!/^\d+(?:\.\d{1,2})?$/.test(s)||!Number.isFinite(Number(s))||Number(s)>100000000)throw Error("Procijenjeni trošak mora biti nenegativan, s najviše dvije decimale.");
 return Math.round(Number(s)*100);
};
const dueDate=v=>{if(!v)return "";if(normalizeCalendarDate(v)!==v)throw Error("Odaberi valjan rok.");return v;};
export const fromCents=c=>c==null?"":String(c/100);
export const basePlanningForm=(r={})=>({title:r.title||"",description:r.description||"",category:r.category||CATEGORIES[0],priority:r.priority||"Normalan",quantity:r.quantity||"",cost:fromCents(r.costCents)});
export const taskForm=(r={})=>({...basePlanningForm(r),status:TASK_STATUSES.includes(r.status)?r.status:TASK_STATUSES[0],due:r.due||"",assigneeId:r.assigneeId||"",completion:r.completion||""});
export function planningPayload(form){
 return {title:text(form.title,160,"naziv",true),description:text(form.description,3000,"opis"),category:option(form.category,CATEGORIES,"kategoriju"),priority:option(form.priority,PRIORITIES,"prioritet"),quantity:text(form.quantity,80,"količinu"),costCents:planningCost(form.cost)};
}
export function taskPayload(form,members,original=null){
 const id=String(form.assigneeId||""),person=members.find(p=>p.id===id);
 if(id&&!person&&id!==original?.assigneeId)throw Error("Odaberi postojećeg člana društva.");
 return {...planningPayload(form),status:option(form.status,TASK_STATUSES,"status"),due:dueDate(form.due),assigneeId:id,assigneeName:id?person?memberName(person):original?.assigneeName||"":"",completion:text(form.completion,2000,"napomenu o izvršenju")};
}
export function proposalDecision(form){
 const status=option(form.status,["Novi","Prihvaćen","Odbijen"],"status prijedloga");
 return {status,decisionNote:text(form.decisionNote,1000,"odluku")};
}
export const isOpenTask=r=>TASK_STATUSES.slice(0,2).includes(r.status);
export const overdueTask=(r,today=normalizeCalendarDate(new Date()))=>isOpenTask(r)&&!!r.due&&r.due<today;
export const proposalEditable=(session,r)=>mayEdit(session,"prijedlozi")&&r.createdBy===session.user?.uid&&r.status==="Novi"&&!r.taskId;
export const canReviewProposal=(session,r)=>mayDelete(session,"prijedlozi")&&!r.taskId&&r.status!=="Povučen";
export const canConvertProposal=(session,r)=>canReviewProposal(session,r)&&["Novi","Prihvaćen"].includes(r.status)&&mayEdit(session,"zadaci")&&mayView(session,"clanovi");
export function planningRows(rows,{query="",category="",status="",priority="",mine=false,uid="",clanId="",kind="zadaci",today=normalizeCalendarDate(new Date())}={}){
 return rows.filter(r=>(!category||r.category===category)&&(!priority||r.priority===priority)&&(!status||(status==="overdue"?overdueTask(r,today):status==="open"?isOpenTask(r):r.status===status))&&(!mine||(kind==="prijedlozi"?r.createdBy===uid:!!clanId&&r.assigneeId===clanId))&&rowSearch(query,[r.title,r.description,r.category,r.assigneeName,r.authorName,r.quantity]))
 .sort((a,b)=>kind==="zadaci"?(Number(isOpenTask(b))-Number(isOpenTask(a))||Number(overdueTask(b,today))-Number(overdueTask(a,today))||PRIORITIES.indexOf(b.priority)-PRIORITIES.indexOf(a.priority)||String(a.due||"9999").localeCompare(String(b.due||"9999"))||a.title.localeCompare(b.title,"hr")):(Number(b.status==="Novi")-Number(a.status==="Novi")||Number(b.createdAt?.seconds||0)-Number(a.createdAt?.seconds||0)||a.title.localeCompare(b.title,"hr")));
}
export const planningTaskId=id=>"prijedlog-"+id;
export const planningStatusTone=r=>["Dovršeno","Prihvaćen"].includes(r.status)?"good":["Odbijen","Otkazano","Povučen"].includes(r.status)?"neutral":r.status==="Novi"||r.status==="Za napraviti"?"warning":"blue";
