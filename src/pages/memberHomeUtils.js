import {MODULES,mayView,mayEdit,fullPage} from "./permissionsUtils.js";
import {TERMINAL_ACTIONS} from "./terminalUtils.js";
import {orgRoute} from "./insightsUtils.js";

export const DEFAULT_SHORTCUTS=["trips","loans","faults","checks","idea"];
export const MAX_SHORTCUTS=6;
export const HOME_CARDS=["tasks","statistics","activities","notices"];
// Prikaz sučelja nije pravo pristupa podacima. Svaki aktivni član bira prikaz
// na mobilnom uređaju, dok se na računalu uvijek koristi puni izbornik.
export const canFullView=session=>!!(session?.active&&!session.loading&&session.orgId&&session.user?.uid);
export const MOBILE_TOUCH_QUERY="(max-width: 800px) and (hover: none) and (pointer: coarse)";
export function isMobileDevice({mobileHint=false,userAgent="",touchViewport=false}={}){
 if(mobileHint===true||/iPhone|iPod|Android.*Mobile|Windows Phone/i.test(userAgent))return true;
 // Touchscreen laptop s malim prozorom nije mobilni telefon.
 if(/Windows NT|CrOS|X11; Linux/i.test(userAgent))return false;
 return touchViewport===true;
}
export function memberViewKey(session){
 return canFullView(session)?"firetrack:member-view:"+JSON.stringify([session.orgId,session.user.uid]):null;
}
export function readMemberView(storage,key){
 try{return key&&storage?.getItem(key)==="full"?"full":"compact";}catch{return "compact";}
}
export function writeMemberView(storage,key,mode){
 try{if(key&&["full","compact"].includes(mode))storage?.setItem(key,mode);}catch{/* spremanje je opcionalno */}
}
export function memberViewState(session,{mobile=false,standalone=false,mode="compact"}={}){
 const canChoose=!!(mobile&&!standalone&&canFullView(session));
 return {canChoose,compact:canChoose&&mode!=="full"};
}
export const canAddEvent=session=>mayEdit(session,"dogadaji")&&fullPage(session,"dogadaji");
export const canScan=session=>mayView(session,"popisOpreme")&&fullPage(session,"popisOpreme");
const groups=[
 ["trips","Izlazak / povrat vozila","truck","blue",["tripStart","tripEnd"]],
 ["loans","Posudi / vrati opremu","loan","blue",["loanStart","loanEnd"]],
 ["faults","Prijavi kvar","warning","red",["equipmentFault","vehicleFault"]],
 ["checks","Pregled vozila / opreme","checkbook","green",["vehicleCheck","equipmentCheck"]],
 ["fuel","Točenje goriva","fuel","blue",["fuel"]],
];
export function memberShortcuts(session){
 if(!session?.active||session.loading||!session.orgId)return [];
 const route=(path,params)=>orgRoute(session.orgId,path,params);
 const choices=TERMINAL_ACTIONS.filter(a=>mayEdit(session,a.module)&&fullPage(session,a.module)).map(a=>({...a,to:route(a.path,a.params)}));
 const items=groups.flatMap(([id,label,icon,tone,ids])=>{
   const options=ids.map(key=>choices.find(a=>a.id===key)).filter(Boolean);
   return options.length?[{id,label,icon,tone,choices:options}]:[];
 });
 if(mayEdit(session,"prijedlozi"))items.push({id:"idea",label:"Predloži ideju",icon:"document",tone:"amber",to:route("prijedlozi",{novi:1})});
 if(canScan(session))items.push({id:"scan",label:"Skeniraj opremu",icon:"qr",to:route("popis-opreme",{scan:1})});
 items.push({id:"ownGear",label:"Moja oprema",icon:"memberCard",to:"/moj-profil"});
 // All already-granted modules remain reachable without a management view.
 for(const [key,label,path] of MODULES)if(mayView(session,key))items.push({id:"module:"+key,label:key==="inventar"?"Brzi unos inventure":label,icon:key==="inventar"?"boxes":"list",to:route(path.replace(/^\//,""),key==="inventar"?{brzi:1}:undefined)});
 return items;
}
export function normalizeHomePreferences(value,available){
 const allowed=new Set(available.map(a=>a.id));
 const source=Array.isArray(value?.shortcuts)?value.shortcuts:DEFAULT_SHORTCUTS;
 const cards=Array.isArray(value?.cards)?value.cards:HOME_CARDS;
 return {shortcuts:[...new Set(source)].filter(id=>allowed.has(id)).slice(0,MAX_SHORTCUTS),cards:[...new Set(cards)].filter(id=>HOME_CARDS.includes(id))};
}
export function moveShortcut(ids,index,next){
 if(index<0||next<0||index>=ids.length||next>=ids.length)return ids;
 const result=[...ids];[result[index],result[next]]=[result[next],result[index]];return result;
}
