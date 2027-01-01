import test from "node:test";
import assert from "node:assert/strict";
import {assetLocationKey,locationOptions,locationValues,locationPayload,normalizeInventoryCode,locationChanged} from "../src/pages/inventoryLocations.js";
import {equipmentGroups} from "../src/pages/operativaUtils.js";
import {loanItemKey,matchInventory,sameAsset} from "../src/pages/evidencijaUtils.js";
import {directoryRows,findDirectoryNumber,directoryQRLink,parseEquipmentScan} from "../src/pages/equipmentDirectoryUtils.js";
import {mayEdit,mayView} from "../src/pages/permissionsUtils.js";
test("Vozila imaju zasebne pozicije; stare lokacije i vlastiti nazivi ostaju dostupni",()=>{
 const config=[{id:"l1",name:"Ormarići",vehicleId:"",positions:["Polica 3"]},{id:"v1",name:"Vozila",vehicleId:"ac",positions:["Boks 1 desno"]}];
 const vehicles=[{id:"ac",label:"AC"},{id:"na",label:"Navalno"}],assets=[{lokacija:"Vozila",voziloId:"ac",podlokacija:"Boks 2"},{lokacija:"Stari prostor",podlokacija:"Regal"}];
 const opts=locationOptions(config,vehicles,assets);
 const ac=opts.find(o=>o.key==="vehicle:ac");
 assert.deepEqual(ac.positions,["Boks 1 desno","Boks 2"]);
 assert.deepEqual(locationValues(ac,"Boks 1 desno"),{lokacija:"Vozila",voziloId:"ac",podlokacija:"Boks 1 desno"});
 assert.equal(assetLocationKey(assets[0]),"vehicle:ac");
 assert(opts.some(o=>o.name==="Stari prostor"));assert(opts.some(o=>o.name==="Ormarići"));
 assert.deepEqual(locationPayload(" Ormarići ","",["Polica 3"," Polica 3 ",""]),{name:"Ormarići",vehicleId:"",positions:["Polica 3"]});
 assert(locationChanged(assets[0],locationValues(ac,"Boks 1 desno")));
});
test("Normalizacija i provjera ručne oznake",()=>{
 assert.equal(normalizeInventoryCode(" a 012 "),"A012");assert.equal(normalizeInventoryCode("DVD-12.1"),"DVD-12.1");
 for(const bad of ["","A/12","A?1","č1","a".repeat(41)])assert.throws(()=>normalizeInventoryCode(bad));
});
test("Promjena oznake čuva povijest, zaduženja i stare QR poveznice",()=>{
 const a={id:"item_12345678901234567890",inv:"A099",previousInv:["A001"],naziv:"Mlaznica",kolicina:2,jedinica:"kom",lokacija:"Spremište"};
 const c={id:"ctl",inventarId:a.id,inv:"A001",unosi:[{naziv:"Tjedni pregled"}]};
 const loan={id:"loan",inv:"A001",kolicina:1};
 assert.equal(matchInventory([a],"a001").id,a.id);
 assert.equal(loanItemKey(loan,[],[a]),"inv:A099");
 assert(sameAsset(loan,a.id,a.inv,[a]));
 assert.equal(equipmentGroups([a],[],[c]).length,1);
 const rows=directoryRows({inventar:[a],kontrolnaKnjiga:[c],posudbe:[loan]},{inventar:true,skladiste:true,kontrolnaKnjiga:true,posudbe:true,zaduzenja:true});
 assert.equal(findDirectoryNumber(rows,"A001").asset.id,a.id);assert.equal(rows[0].available,1);assert.equal(rows[0].work.length,1);
 const link=directoryQRLink("demo",a.inv,1,a.id);
 assert.deepEqual(parseEquipmentScan(link,"demo"),{oprema:a.id,komad:"1"});
 assert.equal(link,directoryQRLink("demo","A100",1,a.id));
});
test("Nova spremišta podataka slijede prava inventure i nisu dostupna podmlatku",()=>{
 const session={active:true,role:"member",permissions:{inventar:2}};
 for(const key of ["inventarLokacije","inventarOznake","inventarPremjestanja"]){assert(mayView(session,key));assert(mayEdit(session,key));assert(!mayView({...session,orgType:"youth"},key));}
});
