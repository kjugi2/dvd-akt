import {numberAliases} from "./inventoryLocations.js";
import {normalizeCalendarDate,formatCalendarDate} from "./calendarDates.js";

const str=v=>String(v??"").trim();
const list=v=>Array.isArray(v)?v:[];
export const operationNumber=r=>str(r?.inv||r?.inventarniBroj).toUpperCase().replace(/\s+/g,"");
export const currentFault=r=>list(r?.operativniKvarovi).find(f=>f&&!f.zatvorenDatum)||null;
export const currentTrip=r=>list(r?.operativniIzlasci).find(t=>t&&!t.povratak)||null;
export const vehicleFaultStatus=r=>["Neispravno","U servisu","Izvan uporabe"].includes(r?.status);
export const inventoryFaultStatus=r=>r?.status!=="Rashodovano"&&(["Neispravno","Za servis"].includes(r?.stanje)||["Na servisu","Izvan uporabe"].includes(r?.status));
export const operationFaultLabel=(row,module)=>module==="vozila"?(row?.status||"Izvan službe"):["Neispravno","Za servis"].includes(row?.stanje)?row.stanje:row?.status||"Neispravno";
export const unavailableEquipment=r=>!!currentFault(r)||inventoryFaultStatus(r)||r?.status==="Rashodovano";
export const vehicleAvailable=r=>r?.status==="Operativno"&&!currentFault(r)&&!currentTrip(r);
export function equipmentGroups(assets=[],stock=[],controls=[]){
  const map=new Map();
  const byId=new Map(assets.map(a=>[a.id,a])),byNumber=new Map(assets.flatMap(a=>numberAliases(a).map(n=>[n,a])));
  for(const [module,rows] of [["inventar",assets],["skladiste",stock],["kontrolnaKnjiga",controls]]){
    for(const row of rows){
      if(row.removedAt||row.bookGuard||row.id==="__firetrack_book_revision")continue;
      const original=operationNumber(row);
      const asset=module==="inventar"?row:byId.get(row.inventarId)||byNumber.get(original);
      if(asset?.removedAt)continue;
      const number=asset?operationNumber(asset):original;
      const key=number?"inv:"+number:asset?"inventar:"+asset.id:module+":"+row.id;
      if(!map.has(key))map.set(key,{key,number,sources:[]});
      map.get(key).sources.push({module,row});
    }
  }
  return [...map.values()].map(g=>{
    const primary=g.sources[0];
    const faults=g.sources.flatMap(s=>list(s.row.operativniKvarovi).map(f=>({...s,fault:f})));
    const open=faults.filter(s=>!s.fault.zatvorenDatum);
    const legacy=g.sources.find(s=>s.module==="inventar"&&inventoryFaultStatus(s.row));
    return {...g,primary,faults,open,legacy,name:primary.row.naziv||"Oprema",blocked:!!open.length||!!legacy||primary.row.status==="Rashodovano"};
  });
}
export function equipmentBySource(groups,module,id){return groups.find(g=>g.sources.some(s=>s.module===module&&s.row.id===id));}
export const equipmentFaultCount=groups=>groups.filter(g=>g.open.length||g.legacy).length;
export function localDateTime(date=new Date()){
  const pad=n=>String(n).padStart(2,"0");
  return normalizeCalendarDate(date)+"T"+pad(date.getHours())+":"+pad(date.getMinutes());
}
export function validLocalDateTime(value){
  return /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(str(value))&&!!normalizeCalendarDate(str(value).slice(0,10));
}
export function formatLocalDateTime(value){return validLocalDateTime(value)?formatCalendarDate(value.slice(0,10))+" "+value.slice(11):"—";}
const required=(value,label,max=1200)=>{const s=str(value);if(!s||s.length>max)throw Error(label);return s;};
const optionalNumber=(value,label)=>{const s=str(value).replace(",",".");if(!s)return "";if(!/^\d+(?:\.\d+)?$/.test(s)||!Number.isFinite(Number(s))||Number(s)<0)throw Error(label);return Number(s);};
const day=(value,label)=>{const d=normalizeCalendarDate(value);if(!d)throw Error(label);return d;};
const auditPerson=(form,person)=>({clanId:person?.id||"",clanNaziv:person?[person.ime,person.prezime].filter(Boolean).join(" "):""});
export function faultStartPatch(row,module,form,id,uid,person){
  if(currentFault(row))throw Error("Već postoji otvorena prijava kvara.");
  if(module==="inventar"&&row.status==="Rashodovano")throw Error("Rashodovana stavka nije dostupna.");
  const vehicle=module==="vozila";
  const type=vehicle?["Neispravno","U servisu","Izvan uporabe"]:["Neispravno","Za servis"];
  if(!type.includes(form.stanje))throw Error("Odaberi stanje.");
  const fault={id,datum:day(form.datum,"Odaberi datum prijave."),opis:required(form.opis,"Upiši opis kvara (najviše 1200 znakova)."),stanje:form.stanje,prethodniStatus:str(row.status),prethodnoStanje:str(row.stanje),prijavioUid:uid,...auditPerson(form,person),zatvorenDatum:""};
  const update={operativniKvarovi:[fault,...list(row.operativniKvarovi)]};
  if(vehicle)update.status=form.stanje;
  else if(module==="inventar"){update.stanje=form.stanje;update.status=row.status==="Zaduženo"?"Zaduženo":form.stanje==="Za servis"?"Na servisu":"Izvan uporabe";}
  return update;
}
export function faultClosePatch(row,module,form,id,uid,person){
  const fault=currentFault(row),vehicle=module==="vozila";
  if(!fault&&!(vehicle?vehicleFaultStatus(row):module==="inventar"&&inventoryFaultStatus(row)))throw Error("Nema otvorenog kvara ili zatečene neispravnosti.");
  if(fault&&form.faultId!==fault.id)throw Error("Prijava je izmijenjena. Ponovno otvori obrazac.");
  if(!fault&&form.faultId)throw Error("Kvar je već zatvoren.");
  if(row.status==="Rashodovano")throw Error("Rashodovana stavka ne može se vratiti u uporabu.");
  const date=day(form.datum,"Odaberi datum popravka.");
  if(fault&&date<fault.datum)throw Error("Datum popravka ne može biti prije prijave.");
  const base=fault||{id,datum:"",opis:"Zatečeno stanje – datum prijave nije evidentiran.",stanje:row.stanje||row.status||"",prethodniStatus:"",prethodnoStanje:""};
  const fixed={...base,zatvorenDatum:date,popravak:required(form.opis,"Upiši opis popravka (najviše 1200 znakova)."),trosak:optionalNumber(form.trosak,"Trošak mora biti nenegativan broj."),zatvorioUid:uid,popravioClanId:person?.id||"",popravioClanNaziv:person?[person.ime,person.prezime].filter(Boolean).join(" "):""};
  const update={operativniKvarovi:fault?list(row.operativniKvarovi).map(f=>f.id===fault.id?fixed:f):[fixed,...list(row.operativniKvarovi)]};
  if(vehicle)update.status="Operativno";
  else if(module==="inventar"){
    const allowed=["U uporabi","Na skladištu","Zaduženo"];
    if(!allowed.includes(form.status))throw Error("Odaberi status nakon popravka.");
    update.stanje="Ispravno";update.status=form.status;
  }
  return update;
}
export function tripStartPatch(vehicle,form,id,uid,driver,event){
  if(!vehicleAvailable(vehicle))throw Error("Vozilo nije dostupno za novi izlazak.");
  if(!driver)throw Error("Odaberi vozača iz evidencije članova.");
  if(form.eventId&&!event)throw Error("Odabrani događaj nije dostupan.");
  if(event&&!(Array.isArray(event.vozila)&&event.vozila.includes(vehicle.id)))throw Error("Odabrani događaj nije povezan s vozilom.");
  if(!validLocalDateTime(form.izlazak))throw Error("Upiši datum i vrijeme izlaska.");
  const km=optionalNumber(form.kmOd,"Početna kilometraža mora biti nenegativan broj.");
  const trip={id,izlazak:form.izlazak,povratak:"",clanId:driver.id,clanNaziv:[driver.ime,driver.prezime].filter(Boolean).join(" "),svrha:required(form.svrha,"Upiši svrhu izlaska.",240),eventId:event?.id||"",eventNaziv:event?(event.naziv||event.naslov||event.aktivnostNaziv||"Događaj"):"",kmOd:km,napomena:str(form.napomena).slice(0,1200),upisaoUid:uid};
  return {operativniIzlasci:[trip,...list(vehicle.operativniIzlasci)]};
}
export function tripReturnPatch(vehicle,form,uid){
  const trip=currentTrip(vehicle);
  if(!trip||trip.id!==form.tripId)throw Error("Izlazak više nije aktivan. Ponovno učitaj podatke.");
  if(!validLocalDateTime(form.povratak)||form.povratak<trip.izlazak)throw Error("Povratak ne može biti prije izlaska.");
  const km=optionalNumber(form.kmDo,"Završna kilometraža mora biti nenegativan broj.");
  if(km!==""&&trip.kmOd!==""&&km<Number(trip.kmOd))throw Error("Završna kilometraža ne može biti manja od početne.");
  const closed={...trip,povratak:form.povratak,kmDo:km,napomenaPovratka:str(form.napomena).slice(0,1200),razduzioUid:uid};
  return {operativniIzlasci:list(vehicle.operativniIzlasci).map(t=>t.id===trip.id?closed:t),...(km!==""&&(!str(vehicle.kilometraza)||km>=Number(vehicle.kilometraza))?{kilometraza:String(km)}:{})};
}
export function defaultRepairStatus(row){const prior=currentFault(row)?.prethodniStatus;return ["U uporabi","Na skladištu","Zaduženo"].includes(prior)?prior:row.lokacija==="Vozila"?"U uporabi":"Na skladištu";}
export function operationalPeriodStats(data,period={}){
  const inside=value=>{const d=normalizeCalendarDate(value);return !!d&&(!period.from||d>=period.from)&&(!period.to||d<=period.to);};
  const vehicles=data.vozila||[],trips=vehicles.flatMap(v=>list(v.operativniIzlasci));
  const faults=[...vehicles.flatMap(v=>list(v.operativniKvarovi)),...equipmentGroups(data.inventar,data.skladiste,data.kontrolnaKnjiga).flatMap(g=>g.faults.map(t=>t.fault))];
  const returned=trips.filter(t=>inside(t.povratak));
  const measured=returned.filter(t=>t.kmOd!==""&&t.kmOd!=null&&t.kmDo!==""&&t.kmDo!=null&&Number.isFinite(Number(t.kmOd))&&Number.isFinite(Number(t.kmDo))&&Number(t.kmDo)>=Number(t.kmOd));
  const loanIds=new Set((data.zaduzenja||[]).filter(z=>inside(z.datumYMD)).map(z=>z.izvornoZaduzenjeId||z.id));
  const temporaryIds=new Set((data.posudbe||[]).filter(z=>inside(z.datumYMD)).map(z=>z.izvornoZaduzenjeId||z.id));
  return {loans:loanIds.size,temporaryLoans:temporaryIds.size,trips:trips.filter(t=>inside(t.izlazak)).length,returned:returned.length,kilometers:measured.reduce((sum,t)=>sum+Number(t.kmDo)-Number(t.kmOd),0),withoutKm:returned.length-measured.length,faults:faults.filter(f=>inside(f.datum)).length,repairs:faults.filter(f=>inside(f.zatvorenDatum)).length};
}
