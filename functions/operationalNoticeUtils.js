// Shared by the settings UI, delivery functions and tests. No Firebase dependencies.
export const NOTICE_GROUPS=[
 ["loans","Posudbe i povrati opreme",true],["equipmentFault","Kvarovi i popravci opreme",true],
 ["vehicleTrips","Izlasci i povrat vozila",true],["vehicleFault","Kvarovi i popravci vozila",true],
 ["checks","Pregledi vozila i opreme",true],["fuel","Točenje goriva i kilometraža",true],
 ["maintenance","Održavanje vozila",true],["inventory","Inventar i inventure",true],
 ["assignments","Zaduženja i osobna oprema",true],["certificates","Atesti opreme",true],
 ["events","Događaji i intervencije",false],["presence","Dolasci i odlasci iz doma",false],
 ["planning","Prijedlozi i zadaci",false],["calendar","Kalendar i najam doma",false],
 ["members","Članovi i liječnički pregledi",false],["profile","Promjene korisničkog profila",false],
 ["board","Oglasna ploča",false],["hydrants","Hidrantska mreža",false],["reports","Izvještaji",false],
];
export const NOTICE_KEYS=NOTICE_GROUPS.map(([id])=>id);
export function defaultRouting(type){
 return {commander:true,storekeeper:NOTICE_GROUPS.find(([id])=>id===type)?.[2]===true,accounts:[],push:true};
}
export function normalizeRouting(type,value){
 const base=defaultRouting(type);
 if(!value)return base;
 return {commander:value.commander===true,storekeeper:value.storekeeper===true,push:value.push===true,accounts:[...new Set(Array.isArray(value.accounts)?value.accounts.filter(x=>typeof x==="string"&&x.includes("@")&&x.length<=254).map(x=>x.toLowerCase()):[])].slice(0,80)};
}
const fold=x=>String(x??"").toLocaleLowerCase("hr").normalize("NFD").replace(/\p{Diacritic}/gu,"").trim();
export function dutyFlags(clan={}){
 const values=[...(Array.isArray(clan.duznosti)?clan.duznosti:[clan.duznosti]),...String(clan.uloga??"").split(/\s*[·,;|–—]\s*|\s+-\s+/)].map(fold);
 return {commander:values.includes("zapovjednik"),storekeeper:values.includes("spremistar")};
}
export function selectedRecipient(routing,account,clan){
 const duty=dutyFlags(clan);
 return account?.active===true&&(routing.accounts.includes(String(account.email).toLowerCase())||routing.commander&&duty.commander||routing.storekeeper&&duty.storekeeper);
}
const rows=x=>Array.isArray(x)?x.filter(r=>r&&typeof r.id==="string"):[];
const changes=(a,b,key)=>JSON.stringify(a?.[key]??null)!==JSON.stringify(b?.[key]??null);
const record=(category,title,module,key="record")=>({category,title,module,key});
function transitions(before,after,field,closed,category,module,opening,closing){
 const old=new Map(rows(before?.[field]).map(r=>[r.id,r]));
 return rows(after?.[field]).flatMap(r=>{
 const prev=old.get(r.id);
 if(!prev&&!r[closed])return [record(category,opening,module,r.id+":open")];
 if(r[closed]&&(!prev||!prev[closed]))return [record(category,closing,module,r.id+":close")];
 return [];
 });
}
export function operationalChanges(module,id,before,after){
 if(!after||after.bookGuard||id.startsWith("__firetrack"))return [];
 const added=!before;
 const result=[];
 if(module==="vozila"){
  result.push(...transitions(before,after,"operativniIzlasci","povratak","vehicleTrips",module,"Evidentiran izlazak vozila","Evidentiran povrat vozila"));
  result.push(...transitions(before,after,"operativniKvarovi","zatvorenDatum","vehicleFault",module,"Prijavljen kvar vozila","Zatvoren kvar vozila"));
  if(!result.length&&before&&changes(before,after,"status")&&["Neispravno","U servisu","Izvan uporabe"].includes(after.status))result.push(record("vehicleFault","Vozilo izvan službe",module));
  if(!result.length&&(added||["status","registracija","registracijaVrijediDo","sljedeciServis","model","oznaka"].some(k=>changes(before,after,k))))result.push(record("maintenance",added?"Dodano vozilo":"Promjena podataka vozila",module));
  return result;
 }
 if(["inventar","skladiste","kontrolnaKnjiga"].includes(module)){
  result.push(...transitions(before,after,"operativniKvarovi","zatvorenDatum","equipmentFault",module,"Prijavljen kvar opreme","Zatvoren kvar opreme"));
  if(module==="kontrolnaKnjiga"){
   const prior=new Set(rows(before?.unosi).map(r=>r.id));
   for(const entry of rows(after.unosi))if(!prior.has(entry.id))result.push(record("checks","Evidentiran pregled / rad opreme",module,entry.id));
  }else if(!result.length&&before&&changes(before,after,"status")&&["Neispravno","U servisu","Izvan uporabe"].includes(after.status))result.push(record("vehicleFault","Vozilo izvan službe",module));
  if(!result.length&&(added||["status","stanje","kolicina","lokacija","voziloId"].some(k=>changes(before,after,k))))result.push(record("inventory",added?"Dodana oprema":"Promjena inventara",module));
  return result;
 }
 if(["posudbe","zaduzenja"].includes(module)){
  const category=module==="posudbe"?"loans":"assignments",loan=module==="posudbe";
  if(after.razduzenoDatum&&(added||!before.razduzenoDatum))return [record(category,loan?"Evidentiran povrat posuđene opreme":"Evidentirano razduženje opreme",module)];
  if(added&&!after.razduzenoDatum)return [record(category,loan?"Nova posudba opreme":"Novo zaduženje opreme",module)];
  return [];
 }
 if(module==="terminalLog"&&added)return [record("presence",after.inside?"Evidentiran dolazak u dom":"Evidentiran odlazak iz doma","terminal")];
 if(module==="dogadaji"&&added)return [record("events",after.vrstaDogadaja==="intervention"?"Evidentirana intervencija":"Novi događaj",module)];
 if(module==="dogadaji"&&changes(before,after,"interventionLock")&&after.interventionLock?.locked!==before.interventionLock?.locked)return [record("events",after.interventionLock?.locked?"Intervencija zaključana":"Intervencija otključana",module)];
 if(module==="profileChanges"&&added)return [record("profile","Član je promijenio osobne podatke","clanovi")];
 if(module==="clanovi"&&(added||["lijecnicki","lijecnickiDatum","duznosti","uloga"].some(k=>changes(before,after,k))))return [record("members",added?"Dodan član":"Promjena članske evidencije",module)];
 if(module==="oglasnaPloca"&&added&&!after.archived)return [record("board","Nova objava društva",module)];
 const simple={
  preglediVozila:["checks","Evidentiran pregled vozila"],gorivo:["fuel","Evidentirano točenje goriva"],
  kilometraza:["fuel","Upisana kilometraža"],odrzavanjeVozila:["maintenance","Evidentirano održavanje vozila"],
  inventure:["inventory","Nova inventura"],osobnaOpremaZapisi:["assignments","Upis osobne opreme","osobnaOprema"],
  atesti:["certificates","Evidentiran atest"],prijedlozi:["planning","Novi prijedlog"],zadaci:["planning","Novi zadatak"],
  kalendar:["calendar","Novi termin kalendara"],hidranti:["hydrants","Dodan hidrant"],hidrantPregledi:["hydrants","Pregled hidranta","hidranti"],
  izvjestajiSjednica:["reports","Novo izvješće"],
 };
 const config=simple[module];
 if(config&&(added||(["inventure","atesti","prijedlozi","zadaci","kalendar","preglediVozila","odrzavanjeVozila"].includes(module)&&["status","assigneeId","start","end","vrijediDoYMD"].some(k=>changes(before,after,k)))))return [record(config[0],added?config[1]:"Promjena · "+NOTICE_GROUPS.find(([k])=>k===config[0])[1],config[2]||module)];
 return [];
}

export function deadlineChanges(module,id,row,today){
 if(!row||row.bookGuard||id.startsWith("__firetrack"))return [];
 const days=date=>{
  if(typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;
  const n=Date.parse(date+"T00:00:00Z");
  return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===date?(n-Date.parse(today+"T00:00:00Z"))/86400000:null;
 };
 const result=[];
 const add=(date,category,label,field,thresholds=[30,7,1,0,-1])=>{
   const d=days(date);if(d===null||!thresholds.includes(d))return;
   const suffix=d<0?" · rok istekao":d===0?" · istječe danas":" · rok za "+d+" dana";
   result.push(record(category,label+suffix,module,id+"|"+field+"|"+date+"|"+d));
 };
 if(module==="posudbe"&&!row.razduzenoDatum)add(row.planiraniPovrat,"loans","Rok povrata opreme","planiraniPovrat",[1,0,-1]);
 if(module==="clanovi")add(row.lijecnicki,"members","Liječnički pregled","lijecnicki");
 if(module==="atesti")add(row.vrijediDoYMD,"certificates","Atest opreme","vrijediDoYMD");
 if(module==="vozila"){
  add(row.registracijaVrijediDo,"maintenance","Registracija vozila","registracijaVrijediDo");
  add(row.sljedeciServis,"maintenance","Servis vozila","sljedeciServis");
 }
 return result;
}
