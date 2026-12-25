import {mayView,mayEdit,fullPage} from "./permissionsUtils.js";
import {currentFault,currentTrip,equipmentGroups,vehicleFaultStatus} from "./operativaUtils.js";
import {activeLoan,temporaryLoanStatus} from "./evidencijaUtils.js";
import {boardRows} from "./communicationUtils.js";
import {orgRoute} from "./insightsUtils.js";
const terminalPattern=/^\/app\/[A-Za-z0-9_-]+\/terminal$/;
export const isTerminalPath=path=>typeof path==="string"&&terminalPattern.test(path);
export function terminalReturnPath(path){
  if(typeof path!=="string")return null;
  const [pathname,search=""]=path.split("?");
  if(isTerminalPath(pathname))return pathname;
  const match=pathname.match(/^\/app\/([A-Za-z0-9_-]+)\/[A-Za-z0-9_-]+$/);
  return match&&new URLSearchParams(search).get("terminal")==="1"?"/app/"+match[1]+"/terminal":null;
}
export const TERMINAL_COLLECTIONS=["terminalPresence","vozila","posudbe","inventar","skladiste","kontrolnaKnjiga","oglasnaPloca","kalendar"];
export const TERMINAL_ACTIONS=[
  {id:"intervention",group:"events",label:"Unos intervencije",icon:"flame",tone:"red",module:"dogadaji",path:"intervencije",params:{novi:1,novaVrsta:"intervention"}},
  {id:"training",group:"events",label:"Unos vježbe",icon:"checkbook",tone:"blue",module:"dogadaji",path:"dogadaji",params:{novi:1,novaVrsta:"training"}},
  {id:"activity",label:"Ostala aktivnost",icon:"calendar",tone:"blue",module:"dogadaji",path:"dogadaji",params:{novi:1,novaVrsta:"activity"}},
  {id:"tripStart",group:"trips",label:"Izlazak vozila",icon:"truck",module:"vozila",path:"vozila",params:{operativa:"tripStart"}},
  {id:"tripEnd",group:"trips",label:"Povratak vozila",icon:"truck",module:"vozila",path:"vozila",params:{operativa:"tripEnd"}},
  {id:"loanStart",group:"loans",label:"Posudi opremu",icon:"loan",module:"posudbe",path:"posudbe",params:{novi:1}},
  {id:"loanEnd",group:"loans",label:"Vrati opremu",icon:"equipment",module:"posudbe",path:"posudbe"},
  {id:"equipmentCheck",label:"Pregled opreme",icon:"checkbook",module:"kontrolnaKnjiga",path:"kontrolna-knjiga"},
  {id:"vehicleCheck",label:"Pregled vozila",icon:"clipboard",module:"preglediVozila",path:"kontrolne-liste"},
  {id:"equipmentFault",label:"Kvar opreme",icon:"wrench",tone:"amber",module:"inventar",path:"inventura",params:{operativa:"faultStart"}},
  {id:"vehicleFault",label:"Kvar vozila",icon:"warning",tone:"amber",module:"vozila",path:"vozila",params:{operativa:"faultStart"}},
  {id:"fuel",label:"Evidentiraj gorivo",icon:"fuel",module:"gorivo",path:"gorivo",params:{novi:1}},
];
export function terminalActions(session){
  if(!mayEdit(session,"terminal"))return [];
  return TERMINAL_ACTIONS.filter(a=>mayEdit(session,a.module)&&fullPage(session,a.module)).map(a=>({...a,to:orgRoute(session.orgId,a.path,{...a.params,terminal:1})}));
}
const TERMINAL_GROUPS={
  events:{label:"Unos intervencije / vježbe",icon:"flame",tone:"red"},
  trips:{label:"Izlazak / povratak vozila",icon:"truck"},
  loans:{label:"Posudba / povrat opreme",icon:"loan"},
};
// Group only already authorized links: a grouped button never grants a right.
export function terminalActionGroups(session){
  const tiles=[];
  for(const action of terminalActions(session)){
    if(!action.group){tiles.push({...action});continue;}
    const existing=tiles.find(tile=>tile.id===action.group);
    if(existing)existing.choices.push(action);
    else tiles.push({id:action.group,...TERMINAL_GROUPS[action.group],choices:[action]});
  }
  return tiles;
}
export const canRecordPresence=session=>!!(mayEdit(session,"terminal")&&!session.isSuperAdmin&&session.clanId&&session.user?.uid&&session.user?.email);
const dateFormat=new Intl.DateTimeFormat("hr-HR",{timeZone:"Europe/Zagreb",weekday:"long",day:"numeric",month:"long",year:"numeric"});
const timeFormat=new Intl.DateTimeFormat("hr-HR",{timeZone:"Europe/Zagreb",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
const dayFormat=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Zagreb",year:"numeric",month:"2-digit",day:"2-digit"});
export const terminalClock=now=>({date:dateFormat.format(now),time:timeFormat.format(now)});
export function terminalSnapshot(data={},ready={},now=new Date()){
  const arr=k=>Array.isArray(data[k])?data[k]:[];
  const loaded=(...keys)=>keys.every(k=>ready[k]);
  const today=dayFormat.format(now);
  const loans=arr("posudbe").filter(activeLoan);
  const vehicles=arr("vozila"),trips=vehicles.filter(currentTrip);
  const faultCount=loaded("inventar","skladiste","kontrolnaKnjiga")?equipmentGroups(arr("inventar"),arr("skladiste"),arr("kontrolnaKnjiga")).filter(g=>g.open.length||g.legacy).length:null;
  return {
    present:loaded("terminalPresence")?arr("terminalPresence").filter(r=>r.inside===true).length:null,
    garage:loaded("vozila")?vehicles.length-trips.length:null,
    trips:loaded("vozila")?trips.length:null,
    badVehicles:loaded("vozila")?vehicles.filter(v=>currentFault(v)||vehicleFaultStatus(v)).length:null,
    loans:loaded("posudbe")?loans.length:null,
    overdue:loaded("posudbe")?loans.filter(l=>temporaryLoanStatus(l,today)==="overdue").length:null,
    faults:faultCount,
    announcements:loaded("oglasnaPloca")?boardRows(arr("oglasnaPloca")).slice(0,4).map(r=>({id:r.id,title:r.title,important:r.priority==="important"})):null,
    upcoming:loaded("kalendar")?arr("kalendar").filter(r=>["planned","confirmed"].includes(r.status)&&typeof r.start==="string"&&typeof r.end==="string"&&r.end.slice(0,10)>=today).sort((a,b)=>a.start.localeCompare(b.start)).slice(0,5).map(r=>({id:r.id,title:r.kind==="rental"?"Najam vatrogasnog doma":r.title||"Aktivnost",start:r.start})):null,
  };
}
