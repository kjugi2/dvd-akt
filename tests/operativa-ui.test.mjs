import test from "node:test";
import assert from "node:assert/strict";
import {equipmentGroups,equipmentFaultCount,currentFault,currentTrip,faultStartPatch,faultClosePatch,tripStartPatch,tripReturnPatch,vehicleAvailable,validLocalDateTime,operationFaultLabel} from "../src/pages/operativaUtils.js";
import {equipmentCatalog} from "../src/pages/evidencijaUtils.js";
import {filterVehicles} from "../src/pages/vozilaUtils.js";
import {readFileSync} from "node:fs";
import {Timestamp} from "firebase/firestore";
import {sameBookValue} from "../src/services/evidencijeCore.js";
import {operationalMileage} from "../src/pages/vehicleLedgerUtils.js";
const person={id:"c",ime:"Test",prezime:"Član"};
const asset={id:"MP001",inv:"MP001",naziv:"Pila",status:"Na skladištu",stanje:"Ispravno",kolicina:3,jedinica:"kom"};
const vehicle={id:"v",status:"Operativno",model:"Test",kilometraza:"100"};
const faultForm={datum:"2026-12-20",opis:"Ne pokreće se",stanje:"Neispravno"};
const repair={datum:"2026-12-21",opis:"Popravljeno",trosak:"12,50",status:"Na skladištu"};
const start={clanId:"c",svrha:"Prijevoz",izlazak:"2026-12-20T10:00",kmOd:"100",eventId:"e"};
const event={id:"e",naziv:"Vježba",vozila:["v"]};
test("Prijava kvara mijenja samo živu stavku i zapisuje podatke",()=>{
 const patched={...asset,...faultStartPatch(asset,"inventar",faultForm,"f","uid",person)};
 assert.equal(asset.status,"Na skladištu");assert.equal(patched.status,"Izvan uporabe");assert.equal(patched.stanje,"Neispravno");
 assert.equal(currentFault(patched).clanId,"c");assert.equal(currentFault(patched).prijavioUid,"uid");
 assert.throws(()=>faultStartPatch(patched,"inventar",faultForm,"f2","uid",person),/otvorena/);
});
test("Popravak zatvara točno određenu prijavu i čuva povijest",()=>{
 const row={...asset,...faultStartPatch(asset,"inventar",faultForm,"f","uid",person)};
 assert.throws(()=>faultClosePatch(row,"inventar",{...repair,faultId:"wrong"},"r","uid",person),/izmijenjena/);
 assert.throws(()=>faultClosePatch(row,"inventar",{...repair,datum:"2026-12-19",faultId:"f"},"r","uid",person),/prije/);
 const fixed={...row,...faultClosePatch(row,"inventar",{...repair,faultId:"f"},"r","uid",person)};
 assert.equal(currentFault(fixed),null);assert.equal(fixed.stanje,"Ispravno");assert.equal(fixed.status,"Na skladištu");assert.equal(fixed.operativniKvarovi[0].trosak,12.5);assert.equal(fixed.operativniKvarovi[0].opis,faultForm.opis);
 const again={...fixed,...faultStartPatch(fixed,"inventar",faultForm,"new","uid",person)};assert.equal(again.operativniKvarovi.length,2);
});
test("Isti inventarni broj iz triju evidencija čini jednu opremu i blokira novu posudbu",()=>{
 const manual={id:"s",inv:"mp001",naziv:"Pila",ukupno:3,jedinica:"kom"};
 const book={id:"b",inv:"MP 001",naziv:"Pila",...faultStartPatch({},"kontrolnaKnjiga",faultForm,"f","uid",person)};
 const groups=equipmentGroups([asset],[manual],[book]);assert.equal(groups.length,1);assert.equal(equipmentFaultCount(groups),1);
 const catalog=equipmentCatalog([asset],[manual],[],"",[book]);assert.equal(catalog[0].selectable,false);assert.equal(catalog[0].available,0);
 const fixed={...book,...faultClosePatch(book,"kontrolnaKnjiga",{...repair,faultId:"f"},"r","uid",person)};
 assert.equal(equipmentCatalog([asset],[manual],[],"",[fixed])[0].available,3);
});
test("Kvar ne briše postojeću posudbu; nakon popravka vraća se samo nezadužena količina",()=>{
 const loan={id:"z",inventarId:"MP001",inv:"MP001",kolicina:2,razduzenoDatum:""};
 const faulty={...asset,...faultStartPatch(asset,"inventar",faultForm,"f","uid",person)};
 assert.equal(equipmentCatalog([faulty],[],[loan])[0].available,0);assert.equal(loan.razduzenoDatum,"");
 const fixed={...faulty,...faultClosePatch(faulty,"inventar",{...repair,faultId:"f"},"r","uid",person)};
 assert.equal(equipmentCatalog([fixed],[],[loan])[0].available,1);
});
test("Zatečena neispravnost nema izmišljeni datum prijave",()=>{
 const legacy={...asset,stanje:"Ispravno",status:"Na servisu"};assert.equal(operationFaultLabel(legacy,"inventar"),"Na servisu");
 const fixed=faultClosePatch(legacy,"inventar",repair,"legacy","uid",person);
 assert.equal(fixed.operativniKvarovi[0].datum,"");assert.equal(fixed.operativniKvarovi[0].zatvorenDatum,"2026-12-21");
});
test("Izlazak validira vezu s događajem, vozača, stanje vozila i vrijeme",()=>{
 assert.throws(()=>tripStartPatch(vehicle,start,"t","uid",null,event),/vozača/);
 assert.throws(()=>tripStartPatch(vehicle,start,"t","uid",person,{...event,vozila:[]}),/povezan/);
 assert.throws(()=>tripStartPatch({...vehicle,status:"Neispravno"},start,"t","uid",person,event),/dostupno/);
 assert.equal(validLocalDateTime("2026-02-30T12:00"),false);
 const onRoad={...vehicle,...tripStartPatch(vehicle,start,"t","uid",person,event)};
 assert.equal(vehicleAvailable(onRoad),false);assert.equal(currentTrip(onRoad).eventId,"e");
 assert.throws(()=>tripStartPatch(onRoad,start,"t2","uid",person,event),/dostupno/);
 assert.equal(filterVehicles([vehicle,onRoad],{health:"terrain"}).length,1);
});
test("Povratak ne briše izlazak niti zatvara zasebnu prijavu kvara",()=>{
 const onRoad={...vehicle,...tripStartPatch(vehicle,start,"t","uid",person,event)};
 assert.throws(()=>tripReturnPatch(onRoad,{tripId:"t",povratak:"2026-12-20T09:00",kmDo:101},"uid"),/prije/);
 assert.throws(()=>tripReturnPatch(onRoad,{tripId:"t",povratak:"2026-12-20T11:00",kmDo:99},"uid"),/kilometraža/);
 const broken={...onRoad,...faultStartPatch(onRoad,"vozila",faultForm,"f","uid",person)};
 const returned={...broken,...tripReturnPatch(broken,{tripId:"t",povratak:"2026-12-20T11:00",kmDo:"110"},"uid")};
 assert.equal(currentTrip(returned),null);assert.equal(returned.operativniIzlasci.length,1);assert.equal(returned.kilometraza,"110");assert.equal(vehicleAvailable(returned),false);assert.ok(currentFault(returned));
 const fixed={...returned,...faultClosePatch(returned,"vozila",{...repair,faultId:"f"},"r","uid",person)};
 assert.equal(vehicleAvailable(fixed),true);assert.equal(fixed.operativniIzlasci.length,1);
});
test("Provjera promjena prepoznaje isti Firestore zapis bez obzira na redoslijed polja",()=>{
 const onRoad={...vehicle,...tripStartPatch(vehicle,start,"t","uid",person,event)};
 const updatedAt=new Timestamp(1797760800,123000);
 const a=[updatedAt,onRoad.operativniIzlasci,[{id:"f",opis:"Kvar",clan:{id:"c",ime:"Test"}}]];
 const reversed=Object.fromEntries(Object.entries(currentTrip(onRoad)).reverse());
 const b=[new Timestamp(1797760800,123000),[reversed],[{clan:{ime:"Test",id:"c"},opis:"Kvar",id:"f"}]];
 assert.notEqual(JSON.stringify(a),JSON.stringify(b));
 assert.equal(sameBookValue(a,b),true);
 assert.equal(sameBookValue(a,[b[0],[{...reversed,kmOd:101}],b[2]]),false);
 assert.equal(sameBookValue(a,[new Timestamp(1797760800,124000),b[1],b[2]]),false);
 assert.equal(sameBookValue([reversed,{id:"older"}],[{id:"older"},reversed]),false);
 assert.equal(sameBookValue({a:null},{}),false);
 assert.equal(sameBookValue({a:100},{a:"100"}),false);
});
test("Povratak koristi nepromjenjivu početnu kilometražu iz izlaska; knjižica prikazuje jednu vožnju",()=>{
 const onRoad={...vehicle,...tripStartPatch(vehicle,{...start,kmOd:120},"t","uid",person,event)};
 const form={tripId:"t",povratak:"2026-12-20T11:00",kmOd:5,kmDo:125};
 assert.throws(()=>tripReturnPatch(onRoad,{...form,kmDo:119},"uid"),/početne/);
 const returned={...onRoad,...tripReturnPatch(onRoad,form,"uid")};
 assert.equal(returned.operativniIzlasci[0].kmOd,120);
 assert.equal(returned.kilometraza,"125");
 assert.deepEqual(operationalMileage(returned).map(t=>[t.fromKm,t.toKm,t.distance]),[[120,125,5]]);
 const ui=readFileSync(new URL("../src/components/OperationalUI.jsx",import.meta.url),"utf8");
 assert.match(ui,/closing&&<Field label="Početna kilometraža \(km\)"><input value=\{target\?\.trip\?\.kmOd\?\?""\} readOnly/);
});
test("Statistika operativnih zapisa ne zbraja podijeljene povrate i ne računa nepotpunu kilometražu",async()=>{
 const {operationalPeriodStats}=await import("../src/pages/operativaUtils.js");
 const stats=operationalPeriodStats({vozila:[{operativniIzlasci:[{izlazak:"2026-12-20T11:00",povratak:"2026-12-20T12:00",kmOd:100,kmDo:110},{izlazak:"2026-12-20T13:00",povratak:"2026-12-20T14:00",kmOd:"",kmDo:110}]}],zaduzenja:[{id:"a",datumYMD:"2026-12-20"},{id:"b",izvornoZaduzenjeId:"a",datumYMD:"2026-12-20"}],inventar:[{...asset,operativniKvarovi:[{id:"f",datum:"2026-11-20",zatvorenDatum:"2026-12-20"}]}]}, {from:"2026-12-01",to:"2026-12-31"});
 assert.deepEqual(stats,{loans:1,temporaryLoans:0,trips:2,returned:2,kilometers:10,withoutKm:1,faults:0,repairs:1});
});
test("Prijava kvara ne uklanja stari status vanjskog zaduženja",()=>{
 const row={...asset,status:"Zaduženo"};
 const patch=faultStartPatch(row,"inventar",faultForm,"f","uid",person);
 assert.equal(patch.status,"Zaduženo");assert.equal(patch.stanje,"Neispravno");
});
