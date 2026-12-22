import {KEYS} from "../src/pages/permissionsUtils.js";
const testGrants=Object.fromEntries(KEYS.map(key=>[key,3]));
// Isključivo Firestore Emulator. Ne uvozi produkcijski Firebase projekt.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment} from "@firebase/rules-unit-testing";
import {doc,getDocFromServer,getDocsFromServer,collection,setDoc,serverTimestamp} from "firebase/firestore";
import {createBookService} from "../src/services/evidencijeCore.js";
import {currentFault,currentTrip} from "../src/pages/operativaUtils.js";
import {saveAsset} from "../src/services/inventar.js";
import {operationalMileage} from "../src/pages/vehicleLedgerUtils.js";

if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error("Test pokreni samo kroz Firebase Emulator.");
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules:readFileSync("firestore.rules","utf8")}});
const org="dvd-operativa";
const ref=(db,name,id)=>doc(db,"orgs",org,name,id);
const read=async(db,name,id)=>(await getDocFromServer(ref(db,name,id))).data();
const rows=async(db,name)=>(await getDocsFromServer(collection(db,"orgs",org,name))).docs.map(d=>({...d.data(),id:d.id}));
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async context=>{
   const db=context.firestore();
   await setDoc(doc(db,"orgs",org),{name:"Test DVD",status:"active"});
   for(const [email,role] of [["a@example.test","admin"],["b@example.test","member"]]){
     await setDoc(doc(db,"userIndex",email),{email,orgId:org,role,active:true});
     await setDoc(ref(db,"members",email),{email,role,active:true,permissions:testGrants});
   }
   await setDoc(ref(db,"clanovi","c"),{ime:"Test",prezime:"Član",createdAt:serverTimestamp()});
   await setDoc(ref(db,"vozila","v"),{model:"Test vozilo",status:"Operativno",kilometraza:"100",createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
   await setDoc(ref(db,"dogadaji","e"),{naziv:"Test vježba",vozila:["v"],createdAt:serverTimestamp()});
   await setDoc(ref(db,"inventar","MP001"),{inv:"MP001",prefix:"MP",sequence:1,naziv:"Pila",kategorija:"Motorne pile",kolicina:2,jedinica:"kom",lokacija:"Skladište",stanje:"Ispravno",status:"Na skladištu",createdBy:"seed",updatedBy:"seed",createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
 });
 const a=env.authenticatedContext("a",{email:"a@example.test",email_verified:true}).firestore();
 const b=env.authenticatedContext("b",{email:"b@example.test",email_verified:true}).firestore();
 const outside=env.authenticatedContext("x",{email:"x@example.test",email_verified:true}).firestore();
 const sa=createBookService(a),sb=createBookService(b),sx=createBookService(outside);
 const target={module:"inventar",id:"MP001"};
 const fault={datum:"2026-12-20",opis:"Kvar",stanje:"Neispravno",clanId:"c"};
 const request={target:"member",clanId:"c",datumYMD:"2026-12-20",rows:[{source:"inventory",itemId:"MP001",kolicina:1}]};
 await sa.saveLoans(org,request);
 const results=await Promise.allSettled([sa.saveOperationalFault(org,"a",target,fault),sb.saveOperationalFault(org,"b",target,fault)]);
 assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
 let item=await read(a,"inventar","MP001");assert.equal(item.stanje,"Neispravno");assert.equal(item.operativniKvarovi.length,1);
 await assert.rejects(()=>sb.saveLoans(org,request));
 await assert.rejects(()=>saveAsset(a,org,"a",{...item,id:"MP001",stanje:"Ispravno",status:"Na skladištu"}),/otvoren kvar/);
 let loan=(await rows(a,"zaduzenja"))[0];await sb.returnLoan(org,loan.id,"2026-12-21",1);
 await sa.saveOperationalFault(org,"a",target,{faultId:currentFault(item).id,datum:"2026-12-21",opis:"Popravljeno",status:"Na skladištu",trosak:"10"},true);
 item=await read(a,"inventar","MP001");assert.equal(currentFault(item),null);assert.equal(item.stanje,"Ispravno");assert.equal(item.operativniKvarovi.length,1);
 await sa.saveLoans(org,request);console.log("OK: Istodobne prijave kvara, blokada nove posudbe, povrat i ponovno zaduživanje");
 await sa.saveControlEquipment(org,{source:"inventory",inventarId:"MP001"});
 const book=(await rows(a,"kontrolnaKnjiga"))[0];
 await sa.saveControlEntry(org,book.id,{naziv:"Probni rad",datumYMD:"2026-12-22",clanId:"c",stanje:"Za servis",opis:"Potreban servis",prijaviKvar:true},"","a");
 item=await read(a,"inventar","MP001");const f=currentFault(item);assert.ok(f.controlEntryId);assert.equal(f.controlBookId,book.id);assert.equal(item.status,"Na servisu");
 await assert.rejects(()=>sa.removeControlEntry(org,book.id,f.controlEntryId),/povezan/);
 console.log("OK: Zapis kontrolne knjige i prijava kvara spremljeni atomarno");
 const trip={clanId:"c",svrha:"Test",izlazak:"2026-12-20T12:00",kmOd:100,eventId:"e"};
 const simultaneous=await Promise.allSettled([sa.saveVehicleTrip(org,"a","v",trip),sb.saveVehicleTrip(org,"b","v",trip)]);
 assert.equal(simultaneous.filter(r=>r.status==="fulfilled").length,1);
 let v=await read(a,"vozila","v");assert.equal(v.operativniIzlasci.length,1);
 await assert.rejects(()=>sa.removeOperationalEvent(org,"e"),/povezanu/);
 await sa.saveOperationalFault(org,"a",{module:"vozila",id:"v"},fault);
 await sb.saveVehicleTrip(org,"b","v",{tripId:currentTrip(v).id,povratak:"2026-12-20T13:00",kmDo:110},true);
 v=await read(a,"vozila","v");assert.equal(currentTrip(v),null);assert.ok(currentFault(v));assert.equal(v.kilometraza,"110");
 // Povratak prethodno evidentiranog izlaska s različitim stanjem
 // kilometarsata u vozilu i postojećim sažecima kilometar knjižice/servisa.
 await env.withSecurityRulesDisabled(async context=>{
   const db=context.firestore();
   await setDoc(ref(db,"vozila","v2"),{model:"Drugo vozilo",status:"Operativno",kilometraza:"200",updatedAt:serverTimestamp(),operativniIzlasci:[{svrha:"Prijevoz",kmOd:240,id:"legacy-trip",povratak:"",izlazak:"2026-12-20T12:00",clanId:"c",clanNaziv:"Test Član"}]});
   await setDoc(ref(db,"kilometrazaStanje","v2"),{version:1,lastKm:240});
   await setDoc(ref(db,"odrzavanjeStanje","v2"),{version:1,lastKm:230});
 });
 await assert.rejects(()=>sb.saveVehicleTrip(org,"b","v2",{tripId:"legacy-trip",povratak:"2026-12-20T13:00",kmOd:0,kmDo:239},true),/početne/);
 await sb.saveVehicleTrip(org,"b","v2",{tripId:"legacy-trip",povratak:"2026-12-20T13:00",kmOd:0,kmDo:252},true);
 const returned={...await read(a,"vozila","v2"),id:"v2"};
 assert.equal(currentTrip(returned),null);
 assert.equal(returned.operativniIzlasci[0].kmOd,240);
 assert.equal(returned.kilometraza,"252");
 assert.deepEqual(operationalMileage(returned).map(t=>[t.fromKm,t.toKm,t.distance]),[[240,252,12]]);
 await assert.rejects(()=>sb.saveVehicleTrip(org,"b","v2",{tripId:"legacy-trip",povratak:"2026-12-20T13:00",kmDo:252},true),/više nije aktivan/);
 console.log("OK: Povratak postojećeg izlaska sa sažecima kilometraže, početno stanje sačuvano i jedna vožnja u knjižici");
 await assert.rejects(()=>sx.saveOperationalFault(org,"x",target,fault));
 console.log("OK: Istodobni izlasci, veza s događajem, zaseban kvar vozila i dozvole");
 console.log("PROLAZ: operativne Firestore provjere.");
}finally{await env.cleanup();}
