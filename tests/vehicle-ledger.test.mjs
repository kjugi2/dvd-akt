import test from "node:test";
import assert from "node:assert/strict";
import {MILEAGE,MAINTENANCE,distance,kmValue,currentOdometer,ledgerPayload,ledgerSummary,validateMileage,filteredLedger,serviceDeadline,mergedMileage,operationalRepairs} from "../src/pages/vehicleLedgerUtils.js";
import {mayView,mayEdit,mayDelete,requiredViews,withRequiredViews,NAV_GROUPS,MODULES} from "../src/pages/permissionsUtils.js";
const car={id:"v",model:"MAN",registracija:"KR 100 AA",kilometraza:"42.000"};
const driver={id:"x",ime:"Ana",prezime:"Test"};
const trip=(fromKm,toKm,date="2026-12-20")=>ledgerPayload(MILEAGE,{date,type:"Redovna vožnja",description:"Petrovsko – Krapina",driverId:"x",fromKm,toKm},car,[driver]);
const service=(more={})=>ledgerPayload(MAINTENANCE,{date:"2026-12-20",type:"Servis",description:"Zamjena ulja",provider:"Servis",km:"42500",nextKm:"43500",nextDate:"2027-12-20",cost:"45,60",...more},car);
test("Kilometarsat, razlika, vozač i provjera polja",()=>{
 assert.equal(kmValue("12.5"),null);assert.equal(distance(100,130),30);assert.equal(distance(130,100),null);
 assert.equal(currentOdometer(car,{lastKm:42500},{lastKm:42300}),42500);
 const a=trip("42000","42055"); assert.equal(a.distance,55);assert.equal(a.driverName,"Ana Test");
 assert.throws(()=>trip("42055","42000"),/Završno/);
 assert.throws(()=>trip("0","4","2026-02-31"),/datum/);
});
test("Ispravak, brisanje i kronološka provjera zapisa",()=>{
 const a={...trip(42000,42030),id:"a"},b={...trip(42030,42050,"2026-12-21"),id:"b"};
 validateMileage([b,a]);assert.equal(ledgerSummary(MILEAGE,[a,b]).lastKm,42050);
 assert.equal(ledgerSummary(MILEAGE,[a]).lastKm,42030);assert.equal(ledgerSummary(MILEAGE,[]).lastKm,null);
 assert.throws(()=>validateMileage([a,{...b,fromKm:42010}]),/preklapa/);
 assert.equal(filteredLedger([a,b],"v","2026","12").length,2);
});
test("Servis, troškovi u centima i upozorenja prema km ili datumu",()=>{
 const a=service();assert.equal(a.costCents,4560);assert.equal(ledgerSummary(MAINTENANCE,[a]).nextKm,43500);
 const d=serviceDeadline(car,{lastKm:43100},ledgerSummary(MAINTENANCE,[a]),new Date(2026,11,21));
 assert.equal(d.remaining,400);assert.equal(d.code,"soon");
 assert.equal(serviceDeadline(car,{lastKm:43501},ledgerSummary(MAINTENANCE,[a]),new Date(2026,11,21)).code,"expired");
 assert.throws(()=>service({nextKm:1}),/Sljedeći servis/);
});
test("Postojeći izlazak ne duplicira se, postojeći popravak ostaje vidljiv",()=>{
 const vehicle={...car,operativniIzlasci:[{id:"trip1",izlazak:"2026-12-20T08:00",povratak:"2026-12-20T09:00",kmOd:42000,kmDo:42030}],operativniKvarovi:[{id:"fault",zatvorenDatum:"2026-12-21",trosak:10,popravak:"Test"}]};
 const imported=mergedMileage(vehicle,[]);assert.equal(imported.rows.length,1);assert.equal(imported.rows[0].distance,30);
 assert.equal(mergedMileage(vehicle,[trip(42000,42030)]).rows.length,1);
 assert.equal(mergedMileage(vehicle,[trip(42010,42035)]).conflict,true);
 assert.equal(operationalRepairs(vehicle)[0].costCents,1000);
});
test("Samostalna prava za obje evidencije i podmladak, grupe obuhvaćaju sve module",()=>{
 const s={active:true,role:"member",permissions:withRequiredViews({kilometraza:2})};
 assert.deepEqual(requiredViews({kilometraza:1}),["vozila"]);
 assert(mayEdit(s,MILEAGE));assert(!mayDelete(s,MILEAGE));assert(!mayView(s,MAINTENANCE));assert(mayView(s,"vozila"));assert(!mayEdit(s,"vozila"));
 assert(mayView(s,"odrzavanjeStanje"));assert(!mayEdit(s,"odrzavanjeStanje"));
 assert.deepEqual(new Set(NAV_GROUPS.flatMap(g=>g.keys)),new Set(MODULES.map(m=>m[0])));
});
