import {normalizeCalendarDate,formatCalendarDate,deadlineStatus} from "./calendarDates.js";
import {foldText,eventDate,eventDuration,memberIds,memberTimeMap,eventGroup} from "./dogadajiUtils.js";
import {vehicleDeadlines,vehicleLabel} from "./vozilaUtils.js";
import {activeLoan,loanDisplay,loanTarget,stockRows,memberName,inventoryNumber,durationMinutes} from "./evidencijaUtils.js";

export const MONTHS=["Sij","Velj","Ožu","Tra","Svi","Lip","Srp","Kol","Ruj","Lis","Stu","Pro"];
export const KINDS=[["intervention","Intervencije"],["training","Vježbe i osposobljavanja"],["other","Ostale aktivnosti"],["youth","Podmladak / mladež"]];
const arr=v=>Array.isArray(v)?v:[];
const collator=new Intl.Collator("hr",{sensitivity:"base",numeric:true});
export const orgRoute=(org,path,params={})=>{
  const query=new URLSearchParams(Object.entries(params).filter(([,v])=>v!==""&&v!=null));
  return `/app/${encodeURIComponent(org)}/${path}${query.size?"?"+query:""}`;
};
export const yearRange=year=>({from:year?year+"-01-01":"",to:year?year+"-12-31":""});
export const rangeValid=({from="",to=""})=>(!from||!to||from<=to);
export const inRange=(date,{from="",to=""}={})=>!!date&&(!from||date>=from)&&(!to||date<=to);
export const rangeLabel=({from="",to=""}={})=>from&&to?`${formatCalendarDate(from)} – ${formatCalendarDate(to)}`:from?"Od "+formatCalendarDate(from):to?"Do "+formatCalendarDate(to):"Sva razdoblja";
export function eventStart(event){
  for(const value of [event.pocetak,event.datumYMD,event.datum,event.date,event.start,event.when]){
    if(!value)continue;
    if(typeof value==="string"&&!value.includes("T")){
      const day=normalizeCalendarDate(value);
      if(day){const [y,m,d]=day.split("-").map(Number);return new Date(y,m-1,d);}
    }
    const date=eventDate(value);if(date)return date;
  }
  return null;
}
export function eventDay(event){return normalizeCalendarDate(eventStart(event));}
export function eventClass(event,categories=[],activities=[]){
  const category=categories.find(c=>c.id===event.aktivnostKategorijaId)?.naziv||event.aktivnostKategorijaNaziv||"";
  const activity=activities.find(a=>a.id===event.aktivnostId)?.naziv||event.aktivnostNaziv||event.tip||event.vrsta||"";
  const value=foldText([category,activity,event.tip,event.vrsta,event.category].filter(Boolean).join(" "));
  const group=eventGroup(event,categories,activities);
  const kind=group==="intervention"?"intervention":group==="youth"?"youth":/\b(vjezb|uvjezb|osposoblj|obuk|usavrsav)/.test(value)?"training":"other";
  return {category:category||"Bez kategorije",activity:[...new Set([activity,kind==="intervention"?event.intervencijaPodvrstaNaziv:"",kind==="intervention"?event.intervencijaRucniNaziv:""].filter(Boolean))].join(" › ")||"Bez vrste",kind};
}
export function selectEvents(events,period={},categories=[],activities=[],now=new Date(),kind=""){
  const selected=[],future=[];
  let undated=0;
  if(!rangeValid(period))return {selected,future,undated};
  for(const event of arr(events)){
    const start=eventStart(event);
    if(!start){undated++;continue;}
    const day=normalizeCalendarDate(start);
    if(!inRange(day,period))continue;
    const type=eventClass(event,categories,activities);
    if(kind&&kind!==type.kind)continue;
    const record={...event,_start:start,_day:day,_category:type.category,_activity:type.activity,_kind:type.kind};
    if(start>now)future.push(record);else selected.push(record);
  }
  selected.sort((a,b)=>b._start-a._start);
  future.sort((a,b)=>a._start-b._start);
  return {selected,future,undated};
}
export const minutesByMember=memberTimeMap;
export const eventVehicleIds=event=>[...new Set(arr(event.vozila).map(v=>typeof v==="object"?v?.id:v).filter(Boolean))];

export function activityStats(events,members=[],vehicles=[]){
  const people=new Map(members.map(m=>[m.id,{id:m.id,name:memberName(m),role:m.uloga||"",events:0,interventions:0,minutes:0,withoutTime:0}]));
  const cars=new Map(vehicles.map(v=>[v.id,{id:v.id,name:vehicleLabel(v),type:v.tip||"",events:0,interventions:0,eventMinutes:0}]));
  const categories=new Map();
  const totals={events:0,intervention:0,training:0,other:0,youth:0,minutes:0,memberMinutes:0,participations:0,withoutTime:0,withoutDuration:0};
  for(const event of events){
    const type=event._kind||eventClass(event).kind;
    const isIntervention=type==="intervention";
    const category=event._category||eventClass(event).category;
    const group=categories.get(category)||{name:category,events:0,interventions:0,minutes:0};
    const duration=eventDuration(event),knownDuration=eventDate(event.pocetak)&&eventDate(event.kraj)&&eventDate(event.kraj)>=eventDate(event.pocetak);
    const times=minutesByMember(event),ids=memberIds(event);
    totals.events++;totals[type]++;totals.minutes+=duration;
    if(!knownDuration)totals.withoutDuration++;
    group.events++;group.interventions+=Number(isIntervention);group.minutes+=duration;categories.set(category,group);
    for(const id of ids){
      if(!people.has(id))people.set(id,{id,name:"Član nije u evidenciji",role:"",events:0,interventions:0,minutes:0,withoutTime:0});
      const p=people.get(id);
      p.events++;p.interventions+=Number(isIntervention);totals.participations++;
      if(times.has(id)){p.minutes+=times.get(id);totals.memberMinutes+=times.get(id);}
      else{p.withoutTime++;totals.withoutTime++;}
    }
    for(const id of eventVehicleIds(event)){
      if(!cars.has(id))cars.set(id,{id,name:"Vozilo nije u evidenciji",type:"",events:0,interventions:0,eventMinutes:0});
      const v=cars.get(id);v.events++;v.interventions+=Number(isIntervention);v.eventMinutes+=duration;
    }
  }
  const byEvents=(a,b)=>b.events-a.events||collator.compare(a.name,b.name);
  return {totals,people:[...people.values()].sort(byEvents),vehicles:[...cars.values()].sort(byEvents),categories:[...categories.values()].sort(byEvents)};
}
export function monthSeries(events,period={}){
  const keys=new Map();
  // Za ograničeno razdoblje prikaži i prazne mjesece, a za sva razdoblja samo zabilježene.
  const monthKey=d=>d.slice(0,7);
  const from=period.from&&monthKey(period.from),to=period.to&&monthKey(period.to);
  if(from&&to&&rangeValid(period)){
    const [y,m]=from.split("-").map(Number),[ey,em]=to.split("-").map(Number);
    const count=(ey-y)*12+em-m+1;
    if(count>0&&count<=60){
      for(let i=0;i<count;i++){
        const d=new Date(y,m-1+i,1);
        keys.set(d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0"),{intervention:0,training:0,other:0,youth:0,total:0});
      }
    }
  }
  for(const e of events){
    const date=e._day||eventDay(e);if(!date)continue;
    const key=monthKey(date),row=keys.get(key)||{intervention:0,training:0,other:0,youth:0,total:0};
    row[e._kind||eventClass(e).kind]++;row.total++;keys.set(key,row);
  }
  const multiYear=new Set([...keys.keys()].map(k=>k.slice(0,4))).size>1;
  return [...keys.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([key,row])=>({key,label:MONTHS[Number(key.slice(5))-1]+(multiYear?" "+key.slice(2,4):""),...row}));
}
export const DEADLINE_GROUPS=[["medical","Liječnički"],["atest","Atesti opreme"],["vehicle","Rokovi vozila"]];
export function deadlineRows(members,atests,vehicles,today=new Date()){
  const out=[];
  const add=(group,id,name,detail,date,link)=>{
    const status=deadlineStatus(date,today);
    out.push({group,id,name,detail,date:normalizeCalendarDate(date),...status,link});
  };
  for(const c of arr(members))add("medical",c.id,memberName(c),"Liječnički pregled",c.lijecnicki,{path:"clanovi",params:{clan:c.id}});
  for(const a of arr(atests))add("atest",a.id,a.naziv||a.vrsta||"Oprema",a.serijskiBroj?"Ser. br. "+a.serijskiBroj:"Atest",a.vrijediDoYMD,{path:"atesti",params:{atest:a.id}});
  // Vozila trajno izvan uporabe nisu uključena u nadzor rokova.
  for(const v of arr(vehicles).filter(v=>v.status!=="Izvan uporabe")){
    for(const deadline of vehicleDeadlines(v,today))add("vehicle",v.id+":"+deadline.key,vehicleLabel(v),deadline.title,deadline.date,{path:"vozila",params:{vozilo:v.id}});
  }
  const rank={expired:0,soon:1,missing:2,valid:3};
  return out.sort((a,b)=>rank[a.code]-rank[b.code]||(a.days??Infinity)-(b.days??Infinity)||collator.compare(a.name,b.name));
}
export function deadlineCounts(rows){
  const counts={expired:0,soon:0,missing:0,valid:0};
  for(const row of rows)counts[row.code]++;
  return counts;
}
export function currentLoans(loans,stock,assets,members,vehicles){
  return arr(loans).filter(activeLoan).map(z=>{
    const row=loanDisplay(z,stockRows(stock),assets);
    return {...row,target:loanTarget(row,members,vehicles),targetType:row.primateljVrsta==="external"?"Vanjski primatelj":row.voziloId&&!row.clanId?"Vozilo":"Član",linkId:row.inventarId||row.artikalId||row.inv};
  }).sort((a,b)=>String(b.datumYMD||"").localeCompare(String(a.datumYMD||""))||collator.compare(a.naziv,b.naziv));
}
export function controlRows(books,assets,members,vehicles,period={}){
  const result=[];
  for(const book of arr(books)){
    const asset=assets.find(a=>a.id===book.inventarId);
    for(const entry of arr(book.unosi)){
      if(!entry)continue;
      if(!inRange(normalizeCalendarDate(entry.datumYMD),period))continue;
      const member=members.find(c=>c.id===entry.clanId),vehicle=vehicles.find(v=>v.id===entry.voziloId);
      result.push({id:book.id+":"+(entry.id??result.length),bookId:book.id,oprema:asset?.naziv||book.naziv||"Oprema",inv:inventoryNumber(asset)||inventoryNumber(book),datum:entry.datumYMD,vrsta:entry.naziv||"—",clan:member?memberName(member):entry.korisnik||"—",vozilo:vehicle?vehicleLabel(vehicle):entry.voziloNaziv||"—",minutes:durationMinutes(entry.vrijemeOd||"",entry.vrijemeDo||"")||0,gorivo:entry.dodanoGorivo||"",stanje:entry.stanje||"",opis:entry.opis||""});
    }
  }
  return result.sort((a,b)=>String(b.datum||"").localeCompare(String(a.datum||"")));
}
export function controlSummary(rows){
  return rows.reduce((s,r)=>{const fuel=Number(String(r.gorivo||"").replace(",","."));return {entries:s.entries+1,minutes:s.minutes+r.minutes,fuel:s.fuel+(Number.isFinite(fuel)&&fuel>=0?fuel:0)};},{entries:0,minutes:0,fuel:0});
}
export function meetingPayload(form,members,orgId,original={}){
  const date=normalizeCalendarDate(form.datumYMD),title=String(form.naslov||"").trim();
  if(!date||!title)throw Error("Datum i naslov su obavezni.");
  const ids=[...new Set(arr(form.prisutniIds).filter(Boolean))];
  const byId=new Map(members.map(c=>[c.id,c]));
  const oldNames=original.prisutniNazivi||{};
  return {orgId,datumYMD:date,naslov:title,mjesto:String(form.mjesto||"").trim(),predsjedava:String(form.predsjedava||"").trim(),zapisnicar:String(form.zapisnicar||"").trim(),predsjedavaId:form.predsjedavaId||"",zapisnicarId:form.zapisnicarId||"",
    prisutniIds:ids,prisutniNazivi:Object.fromEntries(ids.map(id=>[id,byId.has(id)?memberName(byId.get(id)):oldNames[id]||"Član nije u evidenciji"])),dnevniRed:String(form.dnevniRed||"").trim(),zakljucci:String(form.zakljucci||"").trim()};
}
export const meetingName=(record,id,members)=>members.find(c=>c.id===id)?memberName(members.find(c=>c.id===id)):record.prisutniNazivi?.[id]||"Član nije u evidenciji";
