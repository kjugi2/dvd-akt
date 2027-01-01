import {INVENTORY_REMOVAL_SOURCES,assertInventoryRemovable} from "../pages/inventoryRemoval.js";
import { collection,doc,getDocFromServer,getDocsFromServer,runTransaction,serverTimestamp,increment } from "firebase/firestore";
import {
  BOOK_LOCK_ID,stockRows,equipmentSnapshot,sameAsset,controlEntry,
  equipmentCatalog,prepareManualStock,prepareLoans,allReservations,activeLoan,loanQuantity,roundQty,matchByNumber,
} from "../pages/evidencijaUtils.js";
import { normalizeCalendarDate } from "../pages/calendarDates.js";
import {STATE_COLLECTIONS,currentOdometer} from "../pages/vehicleLedgerUtils.js";
import {equipmentGroups,equipmentBySource,currentFault,faultStartPatch,faultClosePatch,tripStartPatch,tripReturnPatch} from "../pages/operativaUtils.js";

// Query i transakcijski get mogu vratiti isti Firestore map s drugim
// redoslijedom ključeva. Redoslijed zapisa u polju i stvarne vrijednosti
// i dalje moraju biti jednaki prije upisa.
export function sameBookValue(a,b){
  if(a===b||Object.is(a,b))return true;
  if(a==null||b==null||typeof a!=="object"||typeof b!=="object")return false;
  if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((value,i)=>sameBookValue(value,b[i]));
  if(typeof a.isEqual==="function")return a.constructor===b.constructor&&a.isEqual(b);
  if(Object.getPrototypeOf(a)!==Object.prototype||Object.getPrototypeOf(b)!==Object.prototype)return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(key=>Object.hasOwn(b,key)&&sameBookValue(a[key],b[key]));
}

export function createBookService(db){
const col=(org,name)=>collection(db,"orgs",org,name);
const ref=(org,name,id)=>doc(col(org,name),id);
const rows=snap=>snap.docs.map(d=>({...d.data(),id:d.id}));
const lockRef=org=>ref(org,"skladiste",BOOK_LOCK_ID);
const version=snap=>snap.exists()?Number(snap.data().version)||0:0;
const audit=()=>({updatedAt:serverTimestamp()});
const createAudit=()=>({createdAt:serverTimestamp(),...audit()});
const CONFLICT="BOOK_REVISION_CHANGED";

// Sve nove promjene knjiga prolaze kroz isti revizijski dokument. Ne predstavlja opremu,
// nije vidljiv u zalihama, a nema createdAt pa ga ni stara sortirana evidencija ne prikazuje.
// Ponovno učitaj stvarne zapise sa servera ako drugi klijent u međuvremenu spremi promjenu.
async function mutate(org,names,prepare){
  if(!org)throw Error("Nema odabranog DVD-a.");
  const lock=lockRef(org);
  for(let attempt=0;attempt<5;attempt++){
    const before=await getDocFromServer(lock);
    const rev=version(before);
    const snapshots=await Promise.all(names.map(name=>getDocsFromServer(col(org,name))));
    const data=Object.fromEntries(names.map((name,i)=>[name,rows(snapshots[i])]));
    if(data.skladiste)data.skladiste=stockRows(data.skladiste);
    const plan=prepare(data);
    try {
      return await runTransaction(db,async tx=>{
        const current=await tx.get(lock);
        if(version(current)!==rev)throw Error(CONFLICT);
        // Provjeri relevantne zapise inventure: količina/status mogu se mijenjati izvan knjige.
        for(const target of plan.checks||[]){
          const currentDoc=await tx.get(ref(org,target.name,target.id));
          const currentData=currentDoc.exists()?currentDoc.data():null;
          if(target.missing){if(currentDoc.exists())throw Error(CONFLICT);continue;}
          if(!currentData||!sameBookValue(target.fields.map(k=>currentData[k]??null),target.fields.map(k=>target.row[k]??null)))throw Error(CONFLICT);
        }
        for(const action of plan.writes){
          const document=ref(org,action.name,action.id);
          if(action.remove){tx.delete(document);if(action.removePhotos)tx.delete(doc(document,"prilozi","fotografije"));}
          else if(action.create)tx.set(document,{...action.data,...createAudit()});
          else tx.update(document,{...action.data,...audit(),...(action.name==="inventar"?{updatedBy:action.uid}:{})});
        }
        // A server-side increment is assessed against the actual revision even if
        // another client's commit wins the race before rules evaluate this one.
        // The transaction's read preconditions still prevent stale plan writes.
        if(current.exists())tx.update(lock,{bookGuard:true,version:increment(1),updatedAt:serverTimestamp()});
        else tx.set(lock,{bookGuard:true,version:1,updatedAt:serverTimestamp()});
      });
    }catch(error){
      let changed=error?.message===CONFLICT;
      // The emulator can reject a stale revision with permission-denied before
      // returning a transaction conflict. Retry only after a new server read
      // actually proves that another commit changed the lock. A genuine denied
      // operation (or a denied lock read) must still fail.
      if(!changed&&error?.code==="permission-denied"){
        try{changed=version(await getDocFromServer(lock))!==rev;}catch{throw error;}
      }
      if(!changed)throw error;
      if(attempt===4)throw Error("Podaci su se promijenili. Pokušaj ponovno.");
    }
  }
}
const check=(name,row,fields)=>({name,id:row.id,row,fields});
const assetCheck=asset=>check("inventar",asset,["inv","naziv","kategorija","kolicina","jedinica","status","stanje","operativniKvarovi","lokacija","podlokacija","voziloId","removedAt"]);
const docCheck=(name,row)=>check(name,row,["updatedAt","createdAt"]);
const newId=(org,name)=>doc(col(org,name)).id;

// Pogrešan unos sklanjamo iz živog inventara; dokument i sve oznake ostaju rezervirani.
function removeInventoryMistake(org,uid,original){
  return mutate(org,INVENTORY_REMOVAL_SOURCES,data=>{
    const row=data.inventar.find(a=>a.id===original.id);
    assertInventoryRemovable(row,data);
    if(!sameBookValue(row.updatedAt??null,original.updatedAt??null))throw Error("Stavku je netko izmijenio. Ponovno otvori karton.");
    return {checks:[assetCheck(row),docCheck("inventar",row)],writes:[{name:"inventar",id:row.id,uid,data:{status:"Rashodovano",removedAt:serverTimestamp(),removedBy:uid}}]};
  });
}
function saveControlEquipment(org,form,id=""){
  return mutate(org,["kontrolnaKnjiga","inventar","vozila","skladiste"],data=>{
    const original=data.kontrolnaKnjiga.find(r=>r.id===id);
    if(id&&!original)throw Error("Zapis više ne postoji.");
    const payload=equipmentSnapshot(form,data.inventar,data.vozila,original);
    const manual=!payload.inventarId?matchByNumber(data.skladiste,payload.inv):null;
    payload.skladisteId=manual?.id||"";
    if(manual)payload.naziv=manual.naziv||payload.naziv;
    if(data.kontrolnaKnjiga.some(r=>r.id!==id&&sameAsset(r,payload.inventarId,payload.inv,data.inventar)))throw Error("Oprema već ima kontrolnu knjigu. Otvori postojeći zapis.");
    if((original?.unosi?.length||original?.operativniKvarovi?.length)&&original.inv&&String(original.inv).replace(/\s+/g,"").toUpperCase()!==payload.inv.replace(/\s+/g,"").toUpperCase()){
      if(!payload.inventarId||!sameAsset(original,payload.inventarId,payload.inv,data.inventar))throw Error("Inventarni broj ne može se mijenjati nakon upisa rada.");
      payload.inv=original.inv; // stari zapis čuva oznaku korištenu u vrijeme rada
    }
    const asset=data.inventar.find(a=>a.id===payload.inventarId);
    return {checks:[...(asset?[assetCheck(asset)]:[]),...(original?[docCheck("kontrolnaKnjiga",original)]:[])],writes:[{name:"kontrolnaKnjiga",id:id||newId(org,"kontrolnaKnjiga"),create:!id,data:{orgId:org,...payload,...(!id?{unosi:[]}: {})}}]};
  });
}
function removeControlEquipment(org,id){
  return mutate(org,["kontrolnaKnjiga"],data=>{
    const row=data.kontrolnaKnjiga.find(r=>r.id===id);
    if(!row)throw Error("Zapis više ne postoji.");
    if(row.unosi?.length||row.operativniKvarovi?.length)throw Error("Oprema ima povijest rada ili kvarova i ne može se obrisati.");
    return {checks:[docCheck("kontrolnaKnjiga",row)],writes:[{name:"kontrolnaKnjiga",id,remove:true}]};
  });
}
function saveControlEntry(org,equipId,form,entryId="",uid="",equipmentTarget=null){
  return mutate(org,["kontrolnaKnjiga","inventar","skladiste","clanovi","vozila"],data=>{
    let row=data.kontrolnaKnjiga.find(r=>r.id===equipId),created=false,sourceGroup=null;
    if(equipmentTarget){
      if(entryId)throw Error("Neispravan novi zapis.");
      const groups=equipmentGroups(data.inventar,data.skladiste,data.kontrolnaKnjiga);
      sourceGroup=equipmentBySource(groups,equipmentTarget.module,equipmentTarget.id);
      if(!sourceGroup?.number||sourceGroup.primary.row.status==="Rashodovano")throw Error("Oprema više nije dostupna.");
      // Ponovno pronađi knjigu unutar transakcijskog zaključavanja: istodobni unos ne stvara duplikat.
      row=sourceGroup.sources.find(s=>s.module==="kontrolnaKnjiga")?.row;
      if(!row){
        const {module,row:source}=sourceGroup.primary;
        const payload=module==="inventar"
          ?equipmentSnapshot({source:"inventory",inventarId:source.id},data.inventar,data.vozila)
          :equipmentSnapshot({source:"manual",inv:sourceGroup.number,naziv:source.naziv,kategorija:source.kategorija||"Ostala oprema",lokacija:source.lokacija||"",voziloId:source.voziloId||""},data.inventar,data.vozila);
        row={id:newId(org,"kontrolnaKnjiga"),orgId:org,...payload,skladisteId:module==="skladiste"?source.id:"",unosi:[]};created=true;
      }
    }
    if(!row)throw Error("Oprema više ne postoji.");
    equipId=row.id;
    if(!entryId&&!row.inv)throw Error("Prvo upiši inventarni broj opreme.");
    const entries=Array.isArray(row.unosi)?row.unosi:[];
    const original=entries.find(e=>e.id===entryId);
    if(entryId&&!original)throw Error("Unos više ne postoji.");
    const payload=controlEntry(form,data.clanovi,data.vozila,original);
    const entry={...payload,id:entryId||newId(org,"kontrolnaKnjiga")};
    const unosi=entryId?entries.map(e=>e.id===entryId?entry:e):[entry,...entries];
    const {id:rowId,...rowData}=row;
    const plan={checks:[...(created?[]:[docCheck("kontrolnaKnjiga",row)]),...(equipmentTarget?sourceGroup.sources.map(s=>operationCheck(s.module,s.row)):[])],writes:[{name:"kontrolnaKnjiga",id:equipId,create:created,data:created?{...rowData,unosi}:{unosi}}]};
    if(form.prijaviKvar){
      if(entryId)throw Error("Kvar prijavi kroz novi zapis ili operativno stanje.");
      if(!uid)throw Error("Nema prijavljenog korisnika.");
      if(!["Neispravno","Za servis"].includes(payload.stanje))throw Error("Za prijavu kvara odaberi odgovarajuće stanje.");
      const group=sourceGroup||equipmentBySource(equipmentGroups(data.inventar,data.skladiste,data.kontrolnaKnjiga),"kontrolnaKnjiga",equipId);
      if(!group||!group.number)throw Error("Prvo upiši inventarni broj.");
      if(group.open.length)throw Error("Oprema već ima otvoren kvar. Isključi novu prijavu i spremi samo zapis rada.");
      const target=group.primary;
      const patch=faultStartPatch(target.row,target.module,{datum:payload.datumYMD,opis:payload.opis,stanje:payload.stanje},newId(org,"kontrolnaKnjiga"),uid,data.clanovi.find(c=>c.id===payload.clanId));
      Object.assign(patch.operativniKvarovi[0],{controlBookId:row.id,controlEntryId:entry.id});
      plan.checks.push(...group.sources.map(s=>operationCheck(s.module,s.row)));
      if(target.module==="kontrolnaKnjiga"&&target.row.id===row.id)Object.assign(plan.writes[0].data,patch);
      else plan.writes.push({name:target.module,id:target.row.id,data:patch,uid});
    }
    return plan;
  });
}
function removeControlEntry(org,equipId,entryId){
  return mutate(org,["kontrolnaKnjiga","inventar","skladiste"],data=>{
    const row=data.kontrolnaKnjiga.find(r=>r.id===equipId);
    if(!row)throw Error("Oprema više ne postoji.");
    const entries=Array.isArray(row.unosi)?row.unosi:[];
    if([...data.kontrolnaKnjiga,...data.inventar,...data.skladiste].some(r=>(r.operativniKvarovi||[]).some(f=>f.controlBookId===equipId&&f.controlEntryId===entryId)))throw Error("Zapis je povezan s povijesti kvara i ne može se obrisati.");
    return {checks:[docCheck("kontrolnaKnjiga",row)],writes:[{name:"kontrolnaKnjiga",id:equipId,data:{unosi:entries.filter(e=>e.id!==entryId)}}]};
  });
}
const loanCollections=["skladiste","zaduzenja","posudbe","inventar","clanovi","vozila","kontrolnaKnjiga"];
function saveManualStock(org,form,id=""){
  return mutate(org,loanCollections,data=>{
    const original=data.skladiste.find(s=>s.id===id);
    if(id&&!original)throw Error("Stavka više ne postoji.");
    const payload=prepareManualStock(form,data.inventar,data.skladiste,allReservations(data.zaduzenja,data.posudbe),original);
    return {checks:original?[docCheck("skladiste",original)]:[],writes:[{name:"skladiste",id:id||newId(org,"skladiste"),create:!id,data:{orgId:org,...payload}}]};
  });
}
function removeManualStock(org,id){
  return mutate(org,["skladiste","zaduzenja","posudbe"],data=>{
    const row=data.skladiste.find(r=>r.id===id);
    if(!row)throw Error("Stavka više ne postoji.");
    if(row.operativniKvarovi?.length||allReservations(data.zaduzenja,data.posudbe).some(z=>z.artikalId===id))throw Error("Oprema ima povijest zaduživanja ili kvarova i ne može se obrisati.");
    return {checks:[docCheck("skladiste",row)],writes:[{name:"skladiste",id,remove:true}]};
  });
}
function saveLoans(org,form,id="",temporary=false){
  const book=temporary?"posudbe":"zaduzenja";
  return mutate(org,loanCollections,data=>{
    const original=data[book].find(z=>z.id===id);
    if(id&&(!original||!activeLoan(original)))throw Error(temporary?"Posudba nije aktivna.":"Zaduženje nije aktivno.");
    if(id&&form.rows?.length!==1)throw Error(temporary?"Uredi jednu posudbu.":"Uredi jedno zaduženje.");
    const catalog=equipmentCatalog(data.inventar,data.skladiste,allReservations(data.zaduzenja,data.posudbe,book,id),"",data.kontrolnaKnjiga);
    const payloads=prepareLoans(form,catalog,data.clanovi,data.vozila,original,temporary);
    const assets=[...new Set(payloads.map(p=>p.inventarId).filter(Boolean))].map(id=>data.inventar.find(a=>a.id===id));
    const stock=[...new Set(payloads.map(p=>p.artikalId).filter(Boolean))].map(id=>data.skladiste.find(a=>a.id===id));
    return {checks:[...assets.map(assetCheck),...stock.map(s=>docCheck("skladiste",s)),...(original?[docCheck(book,original)]:[])],writes:payloads.map(payload=>({name:book,id:id||newId(org,book),create:!id,data:{orgId:org,...payload}}))};
  });
}
function returnLoan(org,id,date,amount,temporary=false){
  const book=temporary?"posudbe":"zaduzenja";
  return mutate(org,[book],data=>{
    const row=data[book].find(z=>z.id===id);
    const day=normalizeCalendarDate(date),n=Number(amount),total=loanQuantity(row||{});
    if(!row||!activeLoan(row))throw Error(temporary?"Posudba više nije aktivna.":"Zaduženje više nije aktivno.");
    if(!day||day<row.datumYMD||!Number.isFinite(n)||n<=0||n>total||(["kom","par","komplet",""].includes(row.jedinica||"")&&!Number.isInteger(n)))throw Error(temporary?"Provjeri datum i količinu povrata.":"Provjeri datum i količinu razduženja.");
    const writes=n===total?[{name:book,id,data:{razduzenoDatum:day}}]:[
      {name:book,id,data:{kolicina:roundQty(total-n)}},
      {name:book,id:newId(org,book),create:true,data:{...Object.fromEntries(Object.entries(row).filter(([k])=>!["id","createdAt","updatedAt"].includes(k))),kolicina:n,razduzenoDatum:day,izvornoZaduzenjeId:id}},
    ];
    return {checks:[docCheck(book,row)],writes};
  });
}
function removeLoan(org,id,temporary=false){
  const book=temporary?"posudbe":"zaduzenja";
  return mutate(org,[book],data=>{
    const row=data[book].find(r=>r.id===id);
    if(!row)throw Error(temporary?"Posudba više ne postoji.":"Zaduženje više ne postoji.");
    return {checks:[docCheck(book,row)],writes:[{name:book,id,remove:true}]};
  });
}


const operationCheck=(module,row)=>check(module,row,["updatedAt","createdAt","status","stanje","inv","operativniKvarovi","operativniIzlasci","kilometraza"]);
function operationPerson(data,form){
  const person=data.clanovi.find(c=>c.id===form.clanId);
  if(form.clanId&&!person)throw Error("Odaberi postojećeg člana.");
  return person;
}
function saveOperationalFault(org,uid,target,form,closing=false){
  if(!uid)throw Error("Nema prijavljenog korisnika.");
  if(!["inventar","skladiste","kontrolnaKnjiga","vozila"].includes(target.module))throw Error("Nepoznat izvor.");
  const names=["inventar","skladiste","kontrolnaKnjiga","vozila","clanovi"];
  return mutate(org,names,data=>{
    const row=data[target.module].find(r=>r.id===target.id);
    if(!row)throw Error("Stavka više nije dostupna.");
    let chosen={module:target.module,row},checks=[operationCheck(target.module,row)];
    if(target.module!=="vozila"){
      const group=equipmentBySource(equipmentGroups(data.inventar,data.skladiste,data.kontrolnaKnjiga),target.module,target.id);
      if(!group?.number)throw Error("Prvo upiši inventarni broj opreme.");
      checks=group.sources.map(s=>operationCheck(s.module,s.row));
      if(!closing){
        if(group.open.length)throw Error("Za ovu opremu već postoji otvoren kvar.");
        chosen=group.primary;
      }else if(!group.open.length&&group.legacy)chosen=group.legacy;
    }
    const person=operationPerson(data,form);
    const patch=closing?faultClosePatch(chosen.row,chosen.module,form,newId(org,"kontrolnaKnjiga"),uid,person):faultStartPatch(chosen.row,chosen.module,form,newId(org,"kontrolnaKnjiga"),uid,person);
    return {checks,writes:[{name:chosen.module,id:chosen.row.id,data:patch,uid}]};
  });
}
function saveVehicleTrip(org,uid,vehicleId,form,returning=false){
  if(!uid)throw Error("Nema prijavljenog korisnika.");
  return mutate(org,["vozila","clanovi","dogadaji",...STATE_COLLECTIONS],data=>{
    const vehicle=data.vozila.find(v=>v.id===vehicleId);
    if(!vehicle)throw Error("Vozilo više nije dostupno.");
    const driver=returning?null:operationPerson(data,form),event=data.dogadaji.find(e=>e.id===form.eventId);
    const states=STATE_COLLECTIONS.map(name=>data[name].find(r=>r.id===vehicleId));
    const latest=currentOdometer(vehicle,...states);
    if(!returning&&form.kmOd!==""&&form.kmOd!=null&&latest!==null&&Number(String(form.kmOd).replace(",","."))<latest)throw Error("Početna kilometraža manja je od zadnjeg evidentiranog stanja. Provjeri kilometar knjižicu.");
    const patch=returning?tripReturnPatch(vehicle,form,uid):tripStartPatch(vehicle,form,newId(org,"vozila"),uid,driver,event);
    const stateChecks=STATE_COLLECTIONS.map((name,i)=>states[i]?check(name,states[i],["version"]):{name,id:vehicleId,missing:true});
    return {checks:[operationCheck("vozila",vehicle),...stateChecks,...(event&&!returning?[check("dogadaji",event,["vozila","naziv","naslov","updatedAt"])]:[])],writes:[{name:"vozila",id:vehicleId,data:patch}]};
  });
}

function removeOperationalEvent(org,id){
  return mutate(org,["dogadaji","vozila"],data=>{
    const row=data.dogadaji.find(e=>e.id===id);
    if(!row)throw Error("Događaj više nije dostupan.");
    if(row.interventionLock?.locked===true)throw Error("Intervencija je zaključana.");
    if(data.vozila.some(v=>(v.operativniIzlasci||[]).some(t=>t.eventId===id)))throw Error("Događaj ima povezanu povijest izlazaka vozila i ne može se obrisati.");
    return {checks:[docCheck("dogadaji",row)],writes:[{name:"dogadaji",id,remove:true,removePhotos:!!row.intervencijaFotoCount}]};
  });
}
const saveTemporaryLoan=(org,form,id="")=>saveLoans(org,form,id,true);
const returnTemporaryLoan=(org,id,date,amount)=>returnLoan(org,id,date,amount,true);
const removeTemporaryLoan=(org,id)=>removeLoan(org,id,true);
return { removeInventoryMistake, saveTemporaryLoan, returnTemporaryLoan, removeTemporaryLoan, saveControlEquipment, removeControlEquipment, saveControlEntry, removeControlEntry, saveManualStock, removeManualStock, saveLoans, returnLoan, removeLoan, saveOperationalFault, saveVehicleTrip, removeOperationalEvent };
}
