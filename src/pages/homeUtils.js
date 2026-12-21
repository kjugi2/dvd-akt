import {deadlineRows,currentLoans,orgRoute} from "./insightsUtils.js";
import {formatCalendarDate,normalizeCalendarDate} from "./calendarDates.js";
import {temporaryLoanStatus,qtyLabel,vehicleName} from "./evidencijaUtils.js";
import {currentFault,currentTrip,equipmentGroups,vehicleFaultStatus,operationFaultLabel,formatLocalDateTime,operationNumber} from "./operativaUtils.js";

import {STATE_COLLECTIONS,serviceDeadline,numberLabel} from "./vehicleLedgerUtils.js";

export const HOME_COLLECTIONS=["dogadaji","aktivnostiKategorije","aktivnosti","clanovi","atesti","vozila","inventar","skladiste","posudbe","kontrolnaKnjiga",...STATE_COLLECTIONS];
const routeFor={inventar:"inventura",skladiste:"knjiga-zaduzenja",kontrolnaKnjiga:"kontrolna-knjiga",vozila:"vozila"};
const alertTone=rows=>rows.some(r=>r.code==="expired")?"expired":rows.some(r=>r.code==="soon")?"soon":"blue";
const summarizeDeadlines=rows=>{
  const expired=rows.filter(r=>r.code==="expired").length,soon=rows.length-expired;
  return [expired&&expired+" isteklo",soon&&soon+" istječe u 30 dana"].filter(Boolean).join(" · ")||"Nema rokova pred istekom";
};
export const HOME_SHORTCUTS=[
  {icon:"loan",label:"Posudi opremu",path:"posudbe",params:{novi:1}},
  {icon:"truck",label:"Izlazak vozila",path:"vozila",params:{operativa:"tripStart"}},
  {icon:"wrench",label:"Kvar opreme",path:"inventura",params:{operativa:"faultStart"}},
  {icon:"warning",label:"Kvar vozila",path:"vozila",params:{operativa:"faultStart"}},
];

// No incomplete source can produce a misleading zero. Each section has its own readiness.
export function homeNotices(orgId,data={},readyBy={},now=new Date()){
  const arr=key=>Array.isArray(data[key])?data[key]:[];
  const ready=(...keys)=>keys.every(key=>readyBy[key]);
  const go=(path,params)=>orgRoute(orgId,path,params);
  const group=(id,title,icon,isReady,rows,summary,link)=>({
    id,title,icon,ready:isReady,count:isReady?rows.length:null,rows:isReady?rows:[],
    summary:isReady?summary:"Podaci se učitavaju ili nisu dostupni",tone:isReady&&rows.length?alertTone(rows):"neutral",link
  });
  const statesReady=ready(...STATE_COLLECTIONS);
  const vehicleRows=arr("vozila").map(v=>{const due=serviceDeadline(v,arr("kilometrazaStanje").find(s=>s.id===v.id),arr("odrzavanjeStanje").find(s=>s.id===v.id),now);return {...v,sljedeciServis:statesReady?due.date:v.sljedeciServis,due};});
  const deadlines=deadlineRows(arr("clanovi"),arr("atesti"),vehicleRows,now);
  const deadlineGroup=(id,title,icon,source,path)=>{
    const rows=deadlines.filter(r=>r.group===id&&["expired","soon"].includes(r.code)).map(r=>({
      id:id+":"+r.id,name:r.name,detail:r.detail+" · "+formatCalendarDate(r.date),code:r.code,status:r.label,to:go(r.link.path,r.link.params),
    }));
    return group(id,title,icon,ready(source),rows,summarizeDeadlines(rows),go(path));
  };
  const mileageDue=statesReady?vehicleRows.filter(v=>["soon","expired"].includes(v.due.kmCode)).map(v=>({
    id:"service-km:"+v.id,name:vehicleName(v),detail:"Servis na "+numberLabel(v.due.target)+" km · "+(v.due.remaining<=0?"Rok dosegnut":"Još "+numberLabel(v.due.remaining)+" km"),
    code:v.due.kmCode,status:v.due.remaining<=0?"Rok dosegnut":"Uskoro servis",to:go("odrzavanje-vozila",{vozilo:v.id}),
  })):[];
  const loans=currentLoans(arr("posudbe"),arr("skladiste"),arr("inventar"),arr("clanovi"),arr("vozila"))
    .map(r=>{
      const overdue=temporaryLoanStatus(r,normalizeCalendarDate(now))==="overdue";
      return {id:"loan:"+r.id,name:[r.inv,r.naziv].filter(Boolean).join(" · "),detail:[r.target,qtyLabel(r.kolicina)+" "+r.jedinica,r.planiraniPovrat&&"Povrat "+formatCalendarDate(r.planiraniPovrat)].filter(Boolean).join(" · "),
        code:overdue?"expired":"blue",status:overdue?"Rok povrata prošao":"Posuđeno",to:go("posudbe",{oprema:r.linkId}),action:go("posudbe",{povrat:r.id}),actionLabel:"Vrati"};
    }).sort((a,b)=>Number(b.code==="expired")-Number(a.code==="expired"));
  const loanSummary=loans.length===1?loans[0].name+(loans[0].code==="expired"?" · Rok povrata prošao":""):loans.length?loans.length+" aktivnih posudbi"+(loans.some(r=>r.code==="expired")?" · Rok povrata prošao":""):"Nema aktivnih posudbi";
  const faultLink=(module,row,kind)=>go(routeFor[module],{[module==="vozila"?"vozilo":"oprema"]:module==="kontrolnaKnjiga"?operationNumber(row)||row.id:row.id,operativa:kind,izvor:module,stavka:row.id});
  const groups=equipmentGroups(arr("inventar"),arr("skladiste"),arr("kontrolnaKnjiga"));
  const faults=groups.filter(g=>g.open.length||g.legacy).map(g=>{
    const t=g.open[0]||g.legacy;
    return {id:"equipment:"+g.key,name:[g.number,g.name].filter(Boolean).join(" · "),detail:t.fault?.opis||operationFaultLabel(t.row,t.module),status:t.fault?.stanje||operationFaultLabel(t.row,t.module),code:"expired",to:faultLink(t.module,t.row,"history"),action:faultLink(t.module,t.row,"faultEnd"),actionLabel:"Popravak"};
  });
  const vehicles=arr("vozila");
  const badVehicles=vehicles.filter(v=>currentFault(v)||vehicleFaultStatus(v)).map(v=>{
    const f=currentFault(v);
    return {id:"vehicle:"+v.id,name:vehicleName(v),detail:f?.opis||operationFaultLabel(v,"vozila"),status:f?.stanje||operationFaultLabel(v,"vozila"),code:"expired",to:faultLink("vozila",v,"history"),action:faultLink("vozila",v,"faultEnd"),actionLabel:"Popravak"};
  });
  const trips=vehicles.filter(currentTrip).map(v=>{
    const t=currentTrip(v);
    return {id:"trip:"+v.id,name:vehicleName(v),detail:[t.clanNaziv,t.svrha,formatLocalDateTime(t.izlazak)].filter(Boolean).join(" · "),status:"Na terenu",code:"blue",to:faultLink("vozila",v,"history"),action:faultLink("vozila",v,"tripEnd"),actionLabel:"Povratak"};
  });
  const operations=[...badVehicles,...faults,...trips];
  const operationSummary=operations.length===1?operations[0].name+" · "+operations[0].status:operations.length?[badVehicles.length&&badVehicles.length+" kvarova vozila",faults.length&&faults.length+" kvarova opreme",trips.length&&trips.length+" izlazaka"].filter(Boolean).join(" · "):"Nema otvorenih kvarova ili izlazaka";
  return [
    deadlineGroup("medical","Liječnički pregledi","heart","clanovi","clanovi"),
    deadlineGroup("atest","Atesti opreme","shield","atesti","atesti"),
    group("loans","Posuđena oprema","loan",ready("posudbe","skladiste","inventar","clanovi","vozila"),loans,loanSummary,go("posudbe")),
    group("operations","Otvoreni kvarovi i izlasci","wrench",ready("vozila","inventar","skladiste","kontrolnaKnjiga"),operations,operationSummary),
    deadlineGroup("vehicle","Rokovi vozila","truck","vozila","vozila"),
    ...(mileageDue.length?[group("service-km","Servis po kilometraži","wrench",ready("vozila",...STATE_COLLECTIONS),mileageDue,mileageDue.length+" vozila za servis",go("odrzavanje-vozila"))]:[]),
  ];
}
