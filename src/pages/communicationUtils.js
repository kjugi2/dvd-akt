import {normalizeCalendarDate,formatCalendarDate} from "./calendarDates.js";
import {homeNotices} from "./homeUtils.js";
import {orgRoute} from "./insightsUtils.js";
import {PROFILE_LABELS} from "./profileUtils.js";
import {mayView} from "./permissionsUtils.js";

export const BOARD_FIELDS={title:120,body:4000};
export const SETTINGS_FIELDS={officialName:160,oib:11,address:180,email:160,phone:40,website:180,houseAddress:180};
export const BOARD_EMPTY={title:"",body:"",priority:"normal",pinned:false,notify:true};
export const SETTINGS_EMPTY={...Object.fromEntries(Object.keys(SETTINGS_FIELDS).map(k=>[k,""])),pushEnabled:true};
export function cleanBoard(value){
  const title=String(value.title??"").trim(),body=String(value.body??"").trim();
  if(!title||!body||title.length>120||body.length>4000)throw Error("Unesi naslov (do 120 znakova) i tekst (do 4000 znakova).");
  if(!["normal","important"].includes(value.priority))throw Error("Odaberi važnost objave.");
  return {title,body,priority:value.priority,pinned:!!value.pinned,notify:!!value.notify};
}
export function cleanOrgSettings(value){
  const result={};
  for(const [key,max] of Object.entries(SETTINGS_FIELDS)){
    const v=String(value[key]??"").trim();
    if(v.length>max)throw Error("Jedno od polja je predugo.");
    result[key]=v;
  }
  if(result.oib&&!/^\d{11}$/.test(result.oib))throw Error("OIB društva treba imati 11 znamenki.");
  if(result.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email))throw Error("Provjeri e-mail društva.");
  if(result.website&&!/^https?:\/\/[^\s]+$/i.test(result.website))throw Error("Web adresa mora počinjati s https:// ili http://.");
  return {...result,pushEnabled:value.pushEnabled!==false};
}
export function stamp(value){return value?.toMillis?.()??0;}
export function boardOrder(a,b){return Number(!!b.pinned)-Number(!!a.pinned)||stamp(b.createdAt)-stamp(a.createdAt)||a.id.localeCompare(b.id);}
export function boardRows(rows,archived=false){return (rows||[]).filter(r=>!!r.archived===archived).sort(boardOrder);}
export const COMM_COLLECTIONS=["profileChanges","oglasnaPloca","zadaci","kalendar","clanovi","atesti","vozila","inventar","skladiste","posudbe","kontrolnaKnjiga","kilometrazaStanje","odrzavanjeStanje"];
export const NOTICE_TYPES={board:"Oglasna ploča",task:"Moji zadaci",calendar:"Kalendar",deadline:"Rokovi i operativa",profile:"Promjene profila",operational:"Operativne obavijesti"};
// Read receipts are keyed by version/change, not by translated text or user data.
function noticeId(kind,id,version){
  const result=[kind,id,version].map(s=>encodeURIComponent(String(s))).join(":");
  return result.length<=900?result:null;
}
function changeCode(value){let h=2166136261;for(const c of String(value)){h=Math.imul(h^c.codePointAt(0),16777619);}return (h>>>0).toString(36);}
const version=r=>stamp(r.updatedAt)||stamp(r.createdAt)||r.revision||0;
export function makeNotices(session,data={},readyBy={},now=new Date()){
  if(!session?.active||session.loading||!session.orgId)return [];
  const org=session.orgId,today=normalizeCalendarDate(now),future=normalizeCalendarDate(new Date(now.getFullYear(),now.getMonth(),now.getDate()+7));
  const arr=k=>readyBy[k]&&mayView(session,k)?data[k]||[]:[];
  const go=(path,params)=>orgRoute(org,path,params);
  const items=[];
  function add(kind,id,rev,title,detail,to,icon,important=false,at=0){
    const key=noticeId(kind,id,rev);
    if(key)items.push({key,kind,title,detail,to,icon,important,at});
  }
  for(const r of boardRows(arr("oglasnaPloca")))add("board",r.id,r.revision,r.title,r.body,go("oglasna-ploca",{objava:r.id}),"megaphone",r.priority==="important",stamp(r.updatedAt));
  for(const r of arr("zadaci"))if(session.clanId&&r.assigneeId===session.clanId&&["Za napraviti","U tijeku"].includes(r.status))
    add("task",r.id,version(r),r.title||"Dodijeljeni zadatak",r.due?"Rok "+formatCalendarDate(r.due):"Nema zadanog roka",go("zadaci",{zadatak:r.id}),"clipboard",!!r.due&&r.due<today,stamp(r.updatedAt));
  for(const r of arr("kalendar"))if(r.kind==="activity"&&["planned","confirmed"].includes(r.status)&&typeof r.start==="string"&&r.start.slice(0,10)>=today&&r.start.slice(0,10)<=future)
    add("calendar",r.id,version(r),r.title||"Buduća aktivnost",formatCalendarDate(r.start.slice(0,10))+" · "+r.start.slice(11,16),go("kalendar",{termin:r.id,datum:r.start.slice(0,10)}),"calendar",false,stamp(r.updatedAt));
  // The admin-only receipts contain the changed field names, never the old/new personal values.
  if(session.role==="admin"||session.role==="superadmin")for(const r of arr("profileChanges")){
    const person=arr("clanovi").find(c=>c.id===r.clanId),name=person?[person.ime,person.prezime].filter(Boolean).join(" "):r.actorEmail;
    const fields=(r.fields||[]).map(k=>PROFILE_LABELS[k]).filter(Boolean);
    add("profile",r.id,1,(name||"Član")+" · Promjena profila",fields.join(", "),r.clanId?go("clanovi",{clan:r.clanId}):go("korisnici"),"users",false,stamp(r.at));
  }
  const safeData=Object.fromEntries(COMM_COLLECTIONS.map(k=>[k,arr(k)]));
  const safeReady=Object.fromEntries(COMM_COLLECTIONS.map(k=>[k,!!readyBy[k]&&mayView(session,k)]));
  for(const group of (session.orgType==="youth"?[]:homeNotices(org,safeData,safeReady,now))){
    if(!group.ready||group.id==="service-km"&&!mayView(session,"odrzavanjeVozila"))continue;
    for(const r of group.rows)if(r.code==="soon"||r.code==="expired")
      add("deadline",r.id,changeCode(r.detail+"|"+r.code),group.title+" · "+r.name,r.detail+" · "+r.status,r.to,group.icon,r.code==="expired");
  }
  return items.sort((a,b)=>Number(b.important)-Number(a.important)||b.at-a.at||a.title.localeCompare(b.title,"hr"));
}
