import {numberAliases} from "./inventoryLocations.js";
import {equipmentGroups,equipmentBySource} from "./operativaUtils.js";
import { normalizeCalendarDate } from "./calendarDates.js";

export const BOOK_LOCK_ID = "__firetrack_book_revision";
export const UNITS = ["kom","par","komplet","m","l","kg"];
export const WORK_TYPES = ["Probni rad","Intervencija","Vježba","Servis","Pregled","Tjedni pregled","Ostalo"];
export const CONTROL_CATEGORIES = ["Motorne pile","Agregati - generatori struje","Agregati - hidraulike","Pumpe","Ostala oprema"];
export const clean = v => String(v ?? "").trim();
export const normalizeInv = v => clean(v).toLocaleUpperCase("hr").replace(/\s+/g,"");
export const fold = v => clean(v).toLocaleLowerCase("hr").normalize("NFD").replace(/\p{Diacritic}/gu,"").replace(/đ/g,"d");
export const idLabel = (rows,id,formatter,fallback="—") => rows.find(r=>r.id===id) ? formatter(rows.find(r=>r.id===id)) : fallback;
export const memberName = c => [c.ime,c.prezime].filter(Boolean).join(" ") || "Član";
export const vehicleName = v => [v.oznaka,v.model,v.registracija].filter(Boolean).join(" · ") || v.tip || "Vozilo";
export const stockRows = rows => (rows||[]).filter(r=>r.id!==BOOK_LOCK_ID && r.bookGuard!==true);
export const inventoryNumber = record => clean(record?.inv || record?.inventarniBroj || "");
export const sourceLabel = record => record.inventarId ? "Inventura" : "Ručni unos";
export const matchInventory = (assets,number) => (assets||[]).find(a=>normalizeInv(number) && numberAliases(a).includes(normalizeInv(number)));
export const matchByNumber = (rows,number,excludeId="") => (rows||[]).find(r=>r.id!==excludeId && normalizeInv(inventoryNumber(r))===normalizeInv(number) && normalizeInv(number));
export const sameAsset = (a,id,number,assets=[]) => Boolean((id && (a.inventarId===id||matchInventory(assets,inventoryNumber(a))?.id===id))||(normalizeInv(number)&&normalizeInv(inventoryNumber(a))===normalizeInv(number)));
export const assetLocation = (a,vehicles) => [a?.lokacija==="Vozila"?idLabel(vehicles,a.voziloId,vehicleName,"Vozilo nije dostupno"):a?.lokacija,a?.podlokacija].filter(Boolean).join(" / ");
export const rowSearch = (q,values) => fold(q).split(/\s+/).filter(Boolean).every(word => values.map(fold).join(" ").includes(word));
export const activeLoan = z => !z.razduzenoDatum;
export const loanQuantity = z => z.kolicina==null || z.kolicina==="" ? 1 : Math.max(0,Number(z.kolicina)||0);
export const quantity = (raw,unit) => {
  const num=Number(String(raw??"").replace(",","."));
  return clean(raw) && Number.isFinite(num) && num>0 && (!["kom","par","komplet"].includes(unit)||Number.isInteger(num)) ? num : null;
};
export const roundQty = n=>Math.round(n*1e8)/1e8;
export const qtyLabel = n => Number(n||0).toLocaleString("hr-HR",{maximumFractionDigits:8});
export const loanTarget = (record,members,vehicles) => record.primateljVrsta==="external" ? (record.primateljNaziv||"Vanjski primatelj") : record.voziloId && !record.clanId
  ? idLabel(vehicles,record.voziloId,vehicleName,record.voziloNaziv||"Vozilo nije u evidenciji")
  : idLabel(members,record.clanId,memberName,record.clanNaziv||"Član nije u evidenciji");

export function equipmentSnapshot(form,assets,vehicles,original=null){
  if(form.source==="inventory"){
    const asset=assets.find(a=>a.id===form.inventarId);
    if(!asset||asset.removedAt||!inventoryNumber(asset))throw Error("Odaberi opremu iz inventure.");
    if(asset.status==="Rashodovano"&&original?.inventarId!==asset.id)throw Error("Rashodovana oprema nije dostupna za novi unos.");
    return {inventarId:asset.id,inv:inventoryNumber(asset),naziv:clean(asset.naziv),kategorija:clean(form.kategorija)||asset.kategorija||"Ostalo",voziloId:asset.lokacija==="Vozila"?asset.voziloId||"":"",lokacija:assetLocation(asset,vehicles),izvor:"inventura"};
  }
  const inv=normalizeInv(form.inv),naziv=clean(form.naziv),kategorija=clean(form.kategorija);
  if(!inv||!naziv||!kategorija)throw Error("Upiši inventarni broj, naziv i kategoriju.");
  const matched=matchInventory(assets,inv);
  if(matched)throw Error("Ovaj inventarni broj postoji u inventuri. Odaberi povezivanje postojeće stavke.");
  if(form.voziloId&&!vehicles.some(v=>v.id===form.voziloId))throw Error("Odaberi postojeće vozilo.");
  return {inventarId:"",inv,naziv,kategorija,voziloId:form.voziloId||"",lokacija:form.voziloId?idLabel(vehicles,form.voziloId,vehicleName):clean(form.lokacija),izvor:"rucno"};
}
export function displayedControl(record,assets,vehicles,stock=[]){
  const asset=assets.find(a=>a.id===record.inventarId)||matchInventory(assets,inventoryNumber(record));
  const manual=record.inventarId?null:stock.find(s=>s.id===record.skladisteId)||matchByNumber(stock,inventoryNumber(record));
  return {...record,asset,skladisteId:manual?.id||record.skladisteId||"",inv:inventoryNumber(asset)||inventoryNumber(manual)||inventoryNumber(record),naziv:asset?.naziv||manual?.naziv||record.naziv||"Oprema",voziloId:asset?asset.lokacija==="Vozila"?asset.voziloId||"":"":record.voziloId||"",lokacija:asset?assetLocation(asset,vehicles):record.lokacija||idLabel(vehicles,record.voziloId,vehicleName,"")};
}
export function controlEntry(form,members,vehicles,original={}){
  const date=normalizeCalendarDate(form.datumYMD);
  const c=members.find(m=>m.id===form.clanId);
  // Starom zapisu dozvoli zadržati izvorni tekst korisnika bez lažnog pridruživanja po imenu.
  const legacy=original.korisnik&&!original.clanId&&!form.clanId ? original.korisnik : "";
  const missingOriginal=original.clanId&&original.clanId===form.clanId&&!c?original.korisnik:"";
  if(!date||!clean(form.naziv)||(!c&&!legacy&&!missingOriginal))throw Error("Odaberi vrstu rada, datum i člana.");
  const from=clean(form.vrijemeOd),to=clean(form.vrijemeDo);
  if(Boolean(from)!==Boolean(to))throw Error("Unesi oba vremena ili ih ostavi praznima.");
  const minutes=durationMinutes(from,to);
  if(minutes===null)throw Error("Vrijeme završetka ne može biti prije početka.");
  const fuel=clean(form.dodanoGorivo);
  if(fuel&&(!Number.isFinite(Number(fuel.replace(",",".")))||Number(fuel.replace(",","."))<0))throw Error("Količina goriva mora biti nenegativan broj.");
  const v=vehicles.find(v=>v.id===form.voziloId);
  if(form.voziloId&&!v&&form.voziloId!==original.voziloId)throw Error("Odaberi postojeće vozilo.");
  return {...original,naziv:clean(form.naziv),datumYMD:date,vrijemeOd:from,vrijemeDo:to,trajanje:from?durationLabel(minutes):"—",opis:clean(form.opis),dodanoGorivo:fuel.replace(",","."),clanId:form.clanId||"",korisnik:c?memberName(c):legacy||missingOriginal,voziloId:form.voziloId||"",voziloNaziv:v?vehicleName(v):form.voziloId?original.voziloNaziv||"":"",stanje:clean(form.stanje)};
}
export function durationMinutes(from,to){
  if(!from&&!to)return 0;
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(from)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(to))return null;
  const min=s=>Number(s.slice(0,2))*60+Number(s.slice(3,5));
  const diff=min(to)-min(from);
  return diff<0?null:diff;
}
export const durationLabel=n=>`${Math.floor(n/60)} h ${String(n%60).padStart(2,"0")} min`;
export const controlStats=rows=>rows.reduce((s,r)=>{for(const e of r.unosi||[]){s.entries++;s.minutes+=durationMinutes(e.vrijemeOd||"",e.vrijemeDo||"")||0;const liters=parseFloat(clean(e.dodanoGorivo).replace(",","."));if(Number.isFinite(liters)&&liters>=0)s.fuel+=liters;}return s;},{equipment:rows.length,entries:0,minutes:0,fuel:0});

export function loanItemKey(record,stock,assets){
  const s=stock.find(x=>x.id===record.artikalId);
  const a=assets.find(x=>x.id===record.inventarId)||matchInventory(assets,inventoryNumber(s)||inventoryNumber(record)||record.oznaka);
  const number=normalizeInv(inventoryNumber(a)||inventoryNumber(s)||inventoryNumber(record)||record.oznaka);
  return number?"inv:"+number:record.inventarId?"asset:"+record.inventarId:"stock:"+(record.artikalId||"");
}
export function reservedByKey(loans,stock,assets,excludeId=""){
  const map=new Map();
  for(const z of loans){if(!activeLoan(z)||z.id===excludeId)continue;const key=loanItemKey(z,stock,assets);map.set(key,roundQty((map.get(key)||0)+loanQuantity(z)));}
  return map;
}
export function equipmentCatalog(assets,stock,loans,excludeId="",controls=[]){
  const manual=stockRows(stock);
  const reserved=reservedByKey(loans,manual,assets,excludeId);
  const groups=equipmentGroups(assets,manual,controls);
  const make=(row,source)=>{
    const inv=inventoryNumber(row);
    const ref=source==="inventory"?{inventarId:row.id}:{artikalId:row.id};
    const key=loanItemKey(ref,manual,assets);
    const total=Number(source==="inventory"?row.kolicina:row.ukupno)||0;
    const used=reserved.get(key)||0;
    const externalAssignment=source==="inventory"&&row.status==="Zaduženo"&&used===0;
    const linked=source==="manual"?matchInventory(assets,inv):null;
    const unit=row.jedinica||"kom";
    const faultBlocked=Boolean(equipmentBySource(groups,source==="inventory"?"inventar":"skladiste",row.id)?.blocked);
    return {id:row.id,source,key,inv,naziv:row.naziv||"Oprema",unit,total,available:externalAssignment||faultBlocked?0:roundQty(total-used),row,linked,externalAssignment,faultBlocked,
      selectable:!!inv&&!linked&&!externalAssignment&&!faultBlocked&&!(source==="inventory"&&["Rashodovano","Izvan uporabe","Na servisu"].includes(row.status))};
  };
  return [...assets.filter(a=>!a.removedAt).map(a=>make(a,"inventory")),...manual.map(a=>make(a,"manual"))];
}
export function prepareManualStock(form,assets,stock,loans,original=null){
  const inv=normalizeInv(form.inv),naziv=clean(form.naziv),unit=UNITS.includes(form.jedinica)?form.jedinica:"kom";
  const total=Number(String(form.ukupno??"").replace(",","."));
  if(!inv||!naziv||!clean(form.ukupno)||!Number.isFinite(total)||total<0||(["kom","par","komplet"].includes(unit)&&!Number.isInteger(total)))throw Error("Upiši inventarni broj, naziv i valjanu ukupnu količinu.");
  if(matchInventory(assets,inv)&&normalizeInv(inventoryNumber(original))!==inv)throw Error("Inventarni broj već postoji u inventuri. Koristi postojeću stavku iz inventure.");
  if(matchByNumber(stock,inv,original?.id))throw Error("Taj inventarni broj već postoji u ručnoj zalihi.");
  if(original?.operativniKvarovi?.length&&normalizeInv(inventoryNumber(original))!==inv)throw Error("Inventarni broj nije moguće mijenjati nakon evidentiranog kvara.");
  const existingLoans=original?loans.filter(z=>z.artikalId===original.id):[];
  if(existingLoans.length&&inventoryNumber(original)&&normalizeInv(inventoryNumber(original))!==inv)throw Error("Inventarni broj ne može se mijenjati nakon zaduženja.");
  if(existingLoans.length&&original?.jedinica&&original.jedinica!==unit)throw Error("Jedinica mjere ne može se mijenjati nakon zaduženja.");
  const prospective=original?stock.map(s=>s.id===original.id?{...s,inv,jedinica:unit,ukupno:total}:s):stock;
  const used=reservedByKey(loans,prospective,assets).get("inv:"+inv)||0;
  if(total+1e-8<used)throw Error("Ukupna količina ne može biti manja od zadužene.");
  return {inv,naziv,jedinica:unit,ukupno:total};
}

export function prepareLoans(form,catalog,members,vehicles,original=null,temporary=false){
  if(!(temporary?["member","external"]:["member","vehicle"]).includes(form.target))throw Error("Odaberi vrstu primatelja.");
  const person=members.find(c=>c.id===form.clanId),vehicle=vehicles.find(v=>v.id===form.voziloId);
  if(form.target==="external"?!clean(form.primateljNaziv):form.target==="vehicle"?!vehicle:!person)throw Error("Odaberi ili upiši primatelja.");
  const date=normalizeCalendarDate(form.datumYMD);
  if(!date)throw Error(temporary?"Odaberi datum posudbe.":"Odaberi datum zaduženja.");
  const due=normalizeCalendarDate(form.planiraniPovrat);
  if(temporary&&(!due||due<date))throw Error("Predviđeni povrat mora biti na dan posudbe ili poslije njega.");
  if(!Array.isArray(form.rows)||!form.rows.length)throw Error("Dodaj barem jednu stavku.");
  const requested=new Map();
  return form.rows.map(row=>{
    const item=catalog.find(c=>c.source===row.source&&c.id===row.itemId);
    if(!item||!item.selectable)throw Error("Odaberi dostupnu stavku s inventarnim brojem. Ako postoji u inventuri, koristi taj izvor.");
    const q=quantity(row.kolicina,item.unit);
    if(q===null)throw Error("Unesi valjanu količinu za odabranu jedinicu mjere.");
    const sum=roundQty((requested.get(item.key)||0)+q);
    requested.set(item.key,sum);
    if(sum>item.available+1e-8)throw Error(`Nema dovoljno dostupne opreme: ${item.inv} – ${item.naziv} (dostupno ${qtyLabel(item.available)} ${item.unit}).`);
    return {inventarId:item.source==="inventory"?item.id:"",artikalId:item.source==="manual"?item.id:"",izvor:item.source==="inventory"?"inventura":"rucno",inv:item.inv,naziv:item.naziv,jedinica:item.unit,kolicina:q,clanId:form.target==="member"?person.id:"",clanNaziv:form.target==="member"?memberName(person):"",voziloId:form.target==="vehicle"?vehicle.id:"",voziloNaziv:form.target==="vehicle"?vehicleName(vehicle):"",datumYMD:date,oznaka:clean(row.oznaka),napomena:clean(row.napomena),razduzenoDatum:original?.razduzenoDatum||"",...(temporary?{primateljVrsta:form.target,primateljNaziv:form.target==="external"?clean(form.primateljNaziv):memberName(person),kontakt:clean(form.kontakt),planiraniPovrat:due}:{})};
  });
}
export function loanDisplay(z,stock,assets){
  const asset=assets.find(a=>a.id===z.inventarId),manual=stock.find(s=>s.id===z.artikalId);
  return {...z,naziv:z.naziv||asset?.naziv||manual?.naziv||"Oprema nije dostupna",inv:inventoryNumber(z)||inventoryNumber(asset)||inventoryNumber(manual)||clean(z.oznaka),jedinica:z.jedinica||asset?.jedinica||manual?.jedinica||"kom",kolicina:loanQuantity(z)};
}
export function csvDownload(filename,rows){
  if(!rows.length)return;
  const cell=v=>{let s=String(v??"");if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
  const keys=Object.keys(rows[0]);
  const csv=[keys.map(cell).join(";"),...rows.map(r=>keys.map(k=>cell(r[k])).join(";"))].join("\r\n");
  const url=URL.createObjectURL(new Blob(["\uFEFF"+csv],{type:"text/csv;charset=utf-8;"}));
  const a=document.createElement("a");a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

// Obje evidencije koriste istu fizičku zalihu. Pri uređivanju izuzmi samo zapis iz odgovarajuće knjige.
export function allReservations(assignments=[],loans=[],excludeBook="",excludeId=""){
  return [...assignments.filter(r=>!(excludeBook==="zaduzenja"&&r.id===excludeId)),...loans.filter(r=>!(excludeBook==="posudbe"&&r.id===excludeId))];
}
export function temporaryLoanStatus(record,today=normalizeCalendarDate(new Date())){
  if(!activeLoan(record))return "returned";
  return record.planiraniPovrat&&record.planiraniPovrat<today?"overdue":"active";
}
