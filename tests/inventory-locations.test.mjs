import test from "node:test";
import assert from "node:assert/strict";
import {assetLocationKey,locationOptions,locationValues,locationPayload,locationEditPlan,locationConfigId,normalizeInventoryCode,locationChanged} from "../src/pages/inventoryLocations.js";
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

test("Zadane i spremljene pozicije dijele jedan popis; prazne i uklonjene se ne vraćaju",()=>{
 const vehicles=[{id:"ac",label:"AC"}];
 const initial=locationOptions([],vehicles,[]);
 assert(initial.find(o=>o.name==="Spremište").positions.includes("Polica 1"));
 assert(initial.find(o=>o.vehicleId==="ac").positions.includes("Krov"));
 const config=[{name:"Spremište",positions:[]},{name:"Ured",positions:[],hidden:true},{name:"Vozila",vehicleId:"ac",positions:["Boks 1"]}];
 const configured=locationOptions(config,vehicles,[]);
 assert.deepEqual(configured.find(o=>o.name==="Spremište").positions,[]);
 assert.deepEqual(configured.find(o=>o.vehicleId==="ac").positions,["Boks 1"]);
 assert(!configured.some(o=>o.name==="Ured"));
 assert(locationOptions(config,vehicles,[{lokacija:"Ured",podlokacija:"Stara polica"}]).some(o=>o.name==="Ured"&&o.positions.includes("Stara polica")));
 assert.equal(locationConfigId("  SPREMIŠTE "),locationConfigId("Spremište"));
});
test("Uređivanje zauzetih pozicija čuva opremu i razdvaja preimenovanje od uklanjanja",()=>{
 const config=[{name:"Spremište",positions:["Polica 1","Polica 2","Ormar"]}];
 const assets=[{id:"A001",lokacija:"Spremište",podlokacija:"Polica 1"},{id:"C001",lokacija:"Spremište",podlokacija:"Polica 2"},{id:"C002",lokacija:"Spremište",podlokacija:"Ormar"},{id:"U001",lokacija:"Ured",podlokacija:"Polica 1"}];
 const original=locationOptions(config,[],assets).find(o=>o.name==="Spremište");
 const rows=[{original:"Polica 1",name:"Boks 1"},{original:"Ormar",name:"Ormar"},{original:null,name:"Nova polica"}];
 const plan=locationEditPlan(original,"Spremište","",rows,assets);
 assert.deepEqual(plan.values.positions,["Boks 1","Ormar","Nova polica"]);
 assert.deepEqual(plan.removed,["Polica 2"]);
 assert.deepEqual(plan.moves.map(m=>[m.id,m.to.podlokacija]),[["A001","Boks 1"],["C001",""]]);
 const rename=locationEditPlan(original,"Središnje spremište","",rows,assets);
 assert.equal(rename.moves.length,3);assert(rename.moves.every(m=>m.to.lokacija==="Središnje spremište"));
 const readd=locationEditPlan(original,"Spremište","",original.positions.map(name=>({original:null,name})),assets);
 assert.deepEqual(readd.moves,[]);assert.deepEqual(readd.removed,[]);
 assert.throws(()=>locationEditPlan(original,"Spremište","",[{original:"Polica 1",name:"Ormar"}],assets),/jedinstveni/);
 assert.throws(()=>locationEditPlan(original,"Spremište","",[{original:null,name:"a"},{original:null,name:"A"}],assets),/već postoji/);
 assert.throws(()=>locationEditPlan(original,"Spremište","",[{original:null,name:" "}],assets),/naziv svake pozicije/);
 assert.throws(()=>locationEditPlan(original,"Spremište","",rows,[...assets,{id:"new",lokacija:"Spremište",podlokacija:"Neplanirano"}]),/nova pozicija/);
});

test("Zadane pozicije vozila nazivaju se boksovi, a postojeći korisnički nazivi ostaju sačuvani",()=>{
 const vehicles=[{id:"navalno",label:"Navalno"}];
 const option=locationOptions([],vehicles,[]).find(o=>o.vehicleId==="navalno");
 assert(option.positions.includes("L1 – lijevi boks 1"));
 assert(option.positions.includes("D3 – desni boks 3"));
 assert(option.positions.includes("Stražnji boks"));
 assert(!option.positions.some(p=>/spremnik/i.test(p)));
 const saved=[{name:"Vozila",vehicleId:"navalno",positions:["Boks 1 desno","Moja pozicija"]}];
 assert.deepEqual(locationOptions(saved,vehicles,[]).find(o=>o.vehicleId==="navalno").positions,saved[0].positions);
});
