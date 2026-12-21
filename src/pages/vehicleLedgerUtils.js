import {normalizeCalendarDate,deadlineStatus} from "./calendarDates.js";
export const MILEAGE="kilometraza", MAINTENANCE="odrzavanjeVozila";
export const STATE_COLLECTIONS=["kilometrazaStanje","odrzavanjeStanje"];
export const ledgerState=module=>module===MILEAGE?STATE_COLLECTIONS[0]:STATE_COLLECTIONS[1];
export const TRIP_TYPES=["Intervencija","Vježba","Redovna vožnja","Servis","Ostalo"];
export const SERVICE_TYPES=["Servis","Popravak","Tehnički pregled","Registracija","Osiguranje","Gume","Ostalo"];
const text=value=>String(value??"").trim();
const required=(value,label,max)=>{const s=text(value);if(!s||s.length>max)throw Error("Provjeri polje: "+label+".");return s;};
export function kmValue(v){
  if(v===null||v===undefined||v==="")return null;
  const raw=String(v).trim();
  if(!/^\d+$/.test(raw))return null;
  const n=Number(raw);return Number.isSafeInteger(n)&&n>=0&&n<=9999999?n:null;
}
export function legacyKm(v){
  if(v==null||v==="")return null;
  const s=String(v).trim().replace(/\s*km$/i,"").replace(/\s/g,"");
  return kmValue(/^\d{1,3}(\.\d{3})+$/.test(s)?s.replace(/\./g,""):s);
}
export const maxKm=(...values)=>{const n=values.map(kmValue).filter(v=>v!==null);return n.length?Math.max(...n):null;};
export function currentOdometer(vehicle, mileage, maintenance){
  return maxKm(legacyKm(vehicle?.kilometraza),mileage?.lastKm,maintenance?.lastKm);
}
export const numberLabel=n=>n==null?"—":new Intl.NumberFormat("hr-HR").format(n);
export const moneyLabel=cents=>cents==null?"—":new Intl.NumberFormat("hr-HR",{style:"currency",currency:"EUR"}).format(cents/100);
export function distance(start,end){const a=kmValue(start),b=kmValue(end);return a!==null&&b!==null&&b>=a?b-a:null;}
const dateValue=(v,label,optional=false)=>{
  if(optional&&!v)return "";
  const date=normalizeCalendarDate(v);
  if(!date||date!==v)throw Error("Neispravan datum: "+label+".");
  return date;
};
export function ledgerPayload(module,form,vehicle,people=[],events=[]){
  if(!vehicle?.id)throw Error("Odaberi vozilo.");
  const base={vehicleId:vehicle.id,vehicleName:required([vehicle.oznaka,vehicle.model,vehicle.registracija].filter(Boolean).join(" · ")||vehicle.tip||"Vozilo","vozilo",240),
    date:dateValue(form.date,"datum"),description:required(form.description,"opis / relacija",500),note:text(form.note).slice(0,1000)};
  if(module===MILEAGE){
    const fromKm=kmValue(form.fromKm),toKm=kmValue(form.toKm),km=distance(fromKm,toKm);
    if(km===null)throw Error("Završno stanje mora biti jednako ili veće od početnog stanja.");
    if(!TRIP_TYPES.includes(form.type))throw Error("Odaberi svrhu vožnje.");
    const person=people.find(p=>p.id===form.driverId);
    if(form.driverId&&!person)throw Error("Odabrani član više nije dostupan.");
    const driverName=required(person?[person.ime,person.prezime].filter(Boolean).join(" "):form.driverName,"vozač",150);
    const event=events.find(e=>e.id===form.eventId&&Array.isArray(e.vozila)&&e.vozila.includes(vehicle.id));
    if(form.eventId&&!event)throw Error("Odabrani događaj nije povezan s vozilom.");
    return {...base,fromKm,toKm,distance:km,type:form.type,driverId:person?.id||"",driverName,eventId:event?.id||"",eventName:event?text(event.naziv||event.naslov||event.aktivnostNaziv).slice(0,200):""};
  }
  if(module!==MAINTENANCE)throw Error("Nepoznata evidencija.");
  if(!SERVICE_TYPES.includes(form.type))throw Error("Odaberi vrstu održavanja.");
  const km=kmValue(form.km),nextKm=form.nextKm===""||form.nextKm==null?null:kmValue(form.nextKm);
  if(km===null)throw Error("Upiši stanje kilometarsata.");
  if(form.nextKm!==""&&form.nextKm!=null&&(nextKm===null||nextKm<km))throw Error("Sljedeći servis mora biti na većoj ili jednakoj kilometraži.");
  const nextDate=dateValue(form.nextDate||"","sljedeći servis",true);
  if(nextDate&&nextDate<base.date)throw Error("Sljedeći servis mora biti nakon datuma zapisa.");
  const value=text(form.cost).replace(",",".");
  if(value&&!/^\d{1,8}(\.\d{1,2})?$/.test(value))throw Error("Upiši ispravan trošak u eurima (najviše dvije decimale).");
  const costCents=value?Math.round(Number(value)*100):null;
  return {...base,type:form.type,km,provider:required(form.provider,"izvršitelj / servis",180),costCents,nextKm,nextDate};
}
export function sortLedger(rows,module){
  return [...rows].sort((a,b)=>b.date.localeCompare(a.date)||(module===MILEAGE?b.toKm-a.toKm:b.km-a.km)||String(b.id).localeCompare(String(a.id)));
}
export function validateMileage(rows){
  const ordered=[...rows].sort((a,b)=>a.date.localeCompare(b.date)||a.fromKm-b.fromKm||a.toKm-b.toKm);
  for(let i=1;i<ordered.length;i++){
    if(ordered[i].fromKm<ordered[i-1].toKm)throw Error("Kilometraža se preklapa s drugim zapisom ili kronološki nije ispravna. Provjeri postojeće vožnje.");
  }
}
// Stanje se uvijek ponovno izračunava iz svih zapisa te vrste, uključujući ispravke i brisanja.
export function ledgerSummary(module,rows){
  const sorted=sortLedger(rows,module);
  if(module===MILEAGE)return {count:rows.length,lastKm:maxKm(...rows.map(r=>r.toKm)),lastDate:sorted[0]?.date||"",nextKm:null,nextDate:""};
  const scheduled=sorted.find(r=>r.type==="Servis"||r.nextKm!=null||r.nextDate);
  return {count:rows.length,lastKm:maxKm(...rows.map(r=>r.km)),lastDate:sorted[0]?.date||"",nextKm:scheduled?.nextKm??null,nextDate:scheduled?.nextDate||""};
}
export function filteredLedger(rows,vehicleId,year,month){
  return rows.filter(r=>r.vehicleId===vehicleId&&(!year||r.date.startsWith(year+"-"))&&(!month||r.date.slice(5,7)===month));
}
export function serviceDeadline(vehicle,mileage,maintenance,today=new Date()){
  const km=currentOdometer(vehicle,mileage,maintenance);
  const target=maintenance?.nextKm??null;
  // A service without a new date keeps the existing manually registered date until explicitly changed.
  const date=maintenance?.nextDate||normalizeCalendarDate(vehicle?.sljedeciServis)||"";
  const remaining=target!==null&&km!==null?target-km:null;
  const dateStatus=deadlineStatus(date,today);
  const kmCode=remaining===null?"missing":remaining<=0?"expired":remaining<=500?"soon":"valid";
  const code=[dateStatus.code,kmCode].includes("expired")?"expired":[dateStatus.code,kmCode].includes("soon")?"soon":[dateStatus.code,kmCode].includes("valid")?"valid":"missing";
  return {km,target,date,remaining,dateStatus,kmCode,code};
}

// Stari evidentirani izlasci automatski su vidljivi u kilometar knjižici.
// Ne kopiramo ih u novu kolekciju, tako da ostaje jedan izvor podataka.
export function operationalMileage(vehicle){
  return (Array.isArray(vehicle?.operativniIzlasci)?vehicle.operativniIzlasci:[]).flatMap((t,i)=>{
    const date=normalizeCalendarDate(t.izlazak),km=distance(t.kmOd,t.kmDo);
    return t.povratak&&date&&km!==null?[{id:"trip:"+String(t.id||i),vehicleId:vehicle.id,date,fromKm:kmValue(t.kmOd),toKm:kmValue(t.kmDo),distance:km,driverName:t.clanNaziv||"—",type:"Izlazak vozila",description:t.svrha||"Evidentirani izlazak",eventId:t.eventId||"",eventName:t.eventNaziv||"",note:[t.napomena,t.napomenaPovratka].filter(Boolean).join(" · "),source:"trip"}]:[];
  });
}
export function operationalRepairs(vehicle){
  return (Array.isArray(vehicle?.operativniKvarovi)?vehicle.operativniKvarovi:[]).flatMap((f,i)=>{
    const date=normalizeCalendarDate(f.zatvorenDatum),cost=f.trosak===""||f.trosak==null?null:Number(f.trosak);
    return date?[{id:"repair:"+String(f.id||i),vehicleId:vehicle.id,date,km:null,type:"Popravak",description:f.popravak||f.opis||"Evidentirani popravak",provider:f.popravioClanNaziv||"—",costCents:cost!==null&&Number.isFinite(cost)&&cost>=0?Math.round(cost*100):null,note:f.opis||"",source:"repair"}]:[];
  });
}
export function mergedMileage(vehicle,manual){
  const imported=operationalMileage(vehicle);
  // Identical readings already in a historical manual record count only once.
  const source=imported.filter(t=>!manual.some(m=>m.date===t.date&&m.fromKm===t.fromKm&&m.toKm===t.toKm));
  const rows=[...manual,...source];let conflict=false;
  try{validateMileage(rows);}catch{conflict=true;}
  return {rows,conflict};
}
