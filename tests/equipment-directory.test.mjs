import test from "node:test";
import assert from "node:assert/strict";
import jsQR from "jsqr";
import {directoryRows,searchDirectory,findDirectoryNumber,findDirectoryAsset,labelCount,validUnit,directoryQRLink,parseEquipmentScan} from "../src/pages/equipmentDirectoryUtils.js";
import {qrMatrix,equipmentQRLink} from "../src/pages/qrUtils.js";
import {cleanPermissions,requiredViews,COLLECTIONS,NAV_GROUPS,mayView,mayEdit} from "../src/pages/permissionsUtils.js";
const org="7OzCQhnGVE0cyIIQ7Uqg";
const asset={id:"AG001",inv:"AG001",naziv:"Agregat",kategorija:"Agregati",kolicina:3,jedinica:"kom",lokacija:"Skladište",stanje:"Ispravno",status:"Na skladištu"};
const data={inventar:[asset],skladiste:[{id:"s1",inv:" ag 001 ",naziv:"Agregat ručno",ukupno:3,jedinica:"kom"},{id:"s2",inv:"RU001",naziv:"Čekić",ukupno:1,jedinica:"kom"},{id:"__firetrack_book_revision",bookGuard:true}],kontrolnaKnjiga:[{id:"c",inv:"AG001",inventarId:"AG001",naziv:"Agregat",unosi:[{id:"u1",naziv:"Tjedni pregled",datumYMD:"2026-12-20"}]},{id:"c2",inv:"MP012",naziv:"Pila"}],posudbe:[{id:"p",inventarId:"AG001",inv:"AG001",kolicina:1}],zaduzenja:[{id:"z",artikalId:"s1",inv:"AG001",kolicina:1}],vozila:[]};
const ready=Object.fromEntries(Object.keys(data).map(k=>[k,true]));
test("Jedan karton za isti inventarni broj, bez udvostručene količine ili zamjene nepoznate količine nulom",()=>{
 const rows=directoryRows(data,ready);
 assert.equal(rows.length,3);
 const r=findDirectoryNumber(rows,"ag 001");assert.equal(r.sources.length,3);assert.equal(r.quantity,3);assert.equal(r.available,1);assert.equal(r.work[0].naziv,"Tjedni pregled");
 assert.equal(findDirectoryAsset(rows,asset.id),r);
 assert.equal(findDirectoryNumber(rows,"MP012").quantity,null);
 assert.equal(searchDirectory(rows,"cekic").length,1);
 assert.equal(directoryRows(data,{inventar:true}).find(r=>r.number==="AG001").available,null);
});
test("QR kod i svaka naljepnica stvarno se dekodiraju; stari kodovi i oznake ostaju valjani",()=>{
 const url=directoryQRLink(org,"AG001",2),m=qrMatrix(url);
 const scale=5,size=(m.length+8)*scale,bytes=new Uint8ClampedArray(size*size*4).fill(255);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  if(m[Math.floor(y/scale)-4]?.[Math.floor(x/scale)-4]){
   const i=(y*size+x)*4;bytes[i]=bytes[i+1]=bytes[i+2]=0;
  }
 }
 assert.equal(jsQR(bytes,size,size)?.data,url);
 assert.deepEqual(parseEquipmentScan(url,org),{broj:"AG001",komad:"2"});
 assert.deepEqual(parseEquipmentScan(equipmentQRLink(org,"AG001",3),org),{oprema:"AG001",komad:"3"});
 assert.deepEqual(parseEquipmentScan(" ag 001 ",org),{broj:"AG001"});
 const r=findDirectoryNumber(directoryRows(data,ready),"AG001");assert.equal(labelCount(r),3);assert.ok(validUnit(r,2));assert.ok(!validUnit(r,4));
});
test("Nema prelaska u drugo društvo niti praćenja vanjskih QR poveznica",()=>{
 for(const bad of [directoryQRLink("OTHER","AG001"),"https://evil.example/#/app/"+org+"/popis-opreme?broj=AG001","javascript:alert(1)","https://firetrack-d9b65.web.app/#/superadmin","https://firetrack-d9b65.web.app/#/app/"+org+"/popis-opreme?broj=one&broj=two"])assert.throws(()=>parseEquipmentScan(bad,org));
});
test("Pristup popisu traži postojeću dozvolu inventure, bez dodatnih ovlasti ili nove kolekcije",()=>{
 assert.ok(requiredViews({popisOpreme:1}).includes("inventar"));assert.ok(!requiredViews({popisOpreme:1}).includes("zaduzenja"));
 assert.ok(!COLLECTIONS.includes("popisOpreme"));assert.ok(NAV_GROUPS.find(g=>g.id==="equipment").keys.includes("popisOpreme"));
 const s={role:"member",active:true,permissions:cleanPermissions({popisOpreme:1,inventar:1})};
 assert.ok(mayView(s,"popisOpreme"));assert.ok(!mayEdit(s,"kontrolnaKnjiga"));assert.ok(!mayView(s,"posudbe"));
});

test("Lokacije i vozila filtriraju se prema stabilnom ID-u, ne nazivu; serijski broj je pretraživ",async()=>{
 const {directoryLocationOptions,filterDirectoryLocation}=await import("../src/pages/equipmentDirectoryUtils.js");
 const items=[{...asset,id:"a",inv:"A1",lokacija:"Vozila",voziloId:"v1",podlokacija:"L1",serijski:"S123"},{...asset,id:"b",inv:"A2",lokacija:"Vozila",voziloId:"v2",podlokacija:"D1"},{...asset,id:"c",inv:"A3",lokacija:"Ured"}];
 const vehicles=[{id:"v1",oznaka:"Kombi"},{id:"v2",oznaka:"Kombi"}];
 const rows=directoryRows({inventar:items,vozila:vehicles});
 assert.equal(filterDirectoryLocation(rows,"vehicles").length,2);
 assert.equal(filterDirectoryLocation(rows,"vehicle:v1")[0].asset.id,"a");
 assert.equal(filterDirectoryLocation(rows,"vehicle:v2")[0].asset.id,"b");
 assert.equal(filterDirectoryLocation(rows,"place:ured")[0].asset.id,"c");
 assert.equal(directoryLocationOptions(rows,vehicles).filter(o=>o.label==="Kombi").length,2);
 assert.equal(searchDirectory(rows,"s123")[0].asset.id,"a");
});

test("Pogrešan unos nestaje iz živog popisa bez oslobađanja starog inventarnog broja",async()=>{
 const {assertInventoryRemovable,activeInventoryRows}=await import("../src/pages/inventoryRemoval.js");
 const {equipmentCatalog,prepareManualStock}=await import("../src/pages/evidencijaUtils.js");
 const {eventEquipmentCatalog}=await import("../src/pages/eventEquipment.js");
 const a={...asset,previousInv:["OLD1"]},removed={...a,status:"Rashodovano",removedAt:{seconds:1}};
 assert.doesNotThrow(()=>assertInventoryRemovable(a,{}));
 for(const links of [{kontrolnaKnjiga:[{inv:"old 1"}]},{posudbe:[{inventarId:a.id,razduzenoDatum:"2026-01-01"}]},{zaduzenja:[{inv:a.inv}]},{skladiste:[{inv:a.inv}]},{dogadaji:[{oprema:["inventar:"+a.id]}]},{preglediVozila:[{items:[{assetId:a.id}]}]},{gorivo:[{kind:"equipment",targetId:a.id}]},{osobnaOpremaZapisi:[{assetId:a.id}]}])assert.throws(()=>assertInventoryRemovable(a,links),/povezana/);
 assert.throws(()=>assertInventoryRemovable({...a,status:"Zaduženo"},{}));
 assert.throws(()=>assertInventoryRemovable({...a,operativniKvarovi:[{}]},{}));
 assert.throws(()=>assertInventoryRemovable(removed,{}));
 assert.deepEqual(activeInventoryRows([removed]),[]);
 assert.deepEqual(directoryRows({inventar:[removed]}),[]);
 assert.deepEqual(equipmentCatalog([removed],[],[]),[]);
 assert.deepEqual(eventEquipmentCatalog([removed]),[]);
 assert.throws(()=>prepareManualStock({inv:"OLD1",naziv:"Pila",ukupno:1},[removed],[],[]),/postoji/);
});
test("Izravno uređivanje i inventura imaju jednake provjere i čuvaju identitet",async()=>{
 const {validateInventoryDraft}=await import("../src/pages/inventoryEditUtils.js");
 const a={...asset,numberMode:"keep",kolicina:"3",lokacija:"Vozila",voziloId:"v1",napomena:"  Ispravljeni opis  "};
 const args=[["Agregati"],["Vozila"],[{id:"v1"}],asset];
 const draft=validateInventoryDraft(a,...args);
 assert.equal(draft.id,asset.id);assert.equal(draft.kolicina,3);assert.equal(draft.napomena,"Ispravljeni opis");
 assert.throws(()=>validateInventoryDraft({...a,voziloId:"v2"},...args));
 assert.throws(()=>validateInventoryDraft({...a,kolicina:"1.2"},...args));
 assert.throws(()=>validateInventoryDraft({...a,serijski:"S1"},...args));
});
