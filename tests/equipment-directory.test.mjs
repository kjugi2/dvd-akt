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
