import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {BACKUP_GROUPS,backupPlan,collectBackup,encodeValue,backupSheets} from "../src/services/backupData.js";
import {COLLECTIONS} from "../src/pages/permissionsUtils.js";
import {createBackupFile,makeWorkbook} from "../src/services/backupFiles.js";

const all=BACKUP_GROUPS.map(g=>g.key);
assert.deepEqual(new Set(backupPlan(all).flatMap(g=>g.collections)),new Set([...COLLECTIONS,"members","accountAudit"]));
assert.throws(()=>backupPlan([]),/Odaberi/);
assert.throws(()=>backupPlan(["../userIndex"]),/Nepoznata/);
class Timestamp {constructor(seconds,nanoseconds){this.seconds=seconds;this.nanoseconds=nanoseconds;}}
class Ref {constructor(path){this.path=path;}}
const types={Timestamp,DocumentReference:Ref};
assert.deepEqual(encodeValue({t:new Timestamp(123,456),r:new Ref("orgs/test/clanovi/a"),special:NaN,collision:{$firetrack:"timestamp",seconds:1}},types),
  {t:{$firetrack:"timestamp",seconds:123,nanoseconds:456},r:{$firetrack:"reference",path:"orgs/test/clanovi/a"},special:{$firetrack:"number",value:"NaN"},collision:{$firetrack:"map",value:{$firetrack:"timestamp",seconds:1}}});
const base="orgs/test",reads=[];
const doc=(path,data,metadata={})=>({id:path.split("/").at(-1),ref:{path},data:()=>data,exists:()=>true,metadata});
const collections={
  clanovi:[doc(base+"/clanovi/a",{ime:"Željko",prezime:"Šerek",oib:"01234567890",lijecnicki:"2027-01-21",napomena:"=1+1"})],
  dogadaji:[doc(base+"/dogadaji/a",{naziv:"Vježba & spašavanje",clanovi:["a","b"],pocetak:"2026-12-20T14:00:00.000Z",clanSudjelovanje:[{id:"a",minutes:0}]})],
  inventar:[doc(base+"/inventar/A001",{inv:"A001",naziv:"Cijev",kolicina:2,createdAt:new Timestamp(1700000000,123456000)})],
  inventure:[doc(base+"/inventure/i",{generation:"g",chunkCount:1,rowCount:1,status:"locked"})],
  "inventure/i/stavke":[doc(base+"/inventure/i/stavke/g_0",{generation:"g",index:0,rows:[{id:"A001",naziv:"Cijev",actual:2}]}),
    doc(base+"/inventure/i/stavke/old_0",{generation:"old",index:0,rows:[{id:"A001",naziv:"Cijev",actual:1}]})],
  skladiste:[doc(base+"/skladiste/__firetrack_book_revision",{version:3,bookGuard:true})],
  kontrolnaKnjiga:[doc(base+"/kontrolnaKnjiga/k",{naziv:"Pumpa",unosi:[{id:"u",datumYMD:"2026-12-21",opis:"Probni rad"}]})],
};
const options={orgId:"test",types,readOrg:async path=>{reads.push(path);return doc(path,{name:"DVD Čačinci"});},
  readCollection:async path=>{reads.push(path);return {docs:collections[path.slice(base.length+1)]||[]};},now:()=>new Date("2026-12-21T11:00:00Z")};
const partial=await collectBackup({...options,selected:["clanovi"]});
assert.deepEqual(reads,[base,base+"/clanovi"]);
assert.deepEqual(Object.keys(partial.collections),["clanovi"]);
assert.equal(partial.collections.clanovi[0].data.oib,"01234567890");
reads.length=0;
const backup=await collectBackup({...options,selected:all});
assert(reads.every(path=>path===base||path.startsWith(base+"/")));
assert.equal(backup.collections.stavke.length,2);
assert.equal(backup.collections.skladiste[0].data.bookGuard,true);
assert.equal(backup.collections.inventar[0].data.createdAt.nanoseconds,123456000);
const sheets=backupSheets(backup);
assert.equal(sheets.find(s=>s.name==="Sudjelovanje članova").rows.length,2);
assert.equal(sheets.find(s=>s.name==="Vrste intervencija").rows.length,67);
assert(sheets.find(s=>s.name==="Događaji").rows[0].some(v=>String(v).includes("Željko Šerek")));
assert.equal(sheets.find(s=>s.name==="Stavke inventura").rows.length,2);
assert.equal(sheets.find(s=>s.name==="Skladište").rows.length,0);
assert.equal(sheets.find(s=>s.name==="Zapisi kontrolne knjige").rows.length,1);
assert.deepEqual(JSON.parse(new TextDecoder().decode(createBackupFile(backup,"json").content)),backup);
const zip=createBackupFile(backup,"zip"),xlsx=createBackupFile(backup,"xlsx");
assert.match(zip.name,/FireTrack-DVD-Cacinci-2026-12-21-110000Z.zip$/);
assert.equal(xlsx.content[0],80);
await assert.rejects(collectBackup({...options,selected:["clanovi"],readCollection:async()=>({docs:[],metadata:{fromCache:true}})}),/sinkronizirani/);
await assert.rejects(collectBackup({...options,selected:["clanovi"],readCollection:async()=>({docs:[doc("orgs/other/clanovi/a",{})]})}),/Neočekivani/);
await assert.rejects(collectBackup({...options,selected:["inventar"],readCollection:async p=>({docs:p.endsWith("/stavke")?[]:collections[p.slice(base.length+1)]||[]})}),/nije potpuna/);
await assert.rejects(collectBackup({...options,selected:["clanovi"],assertActive:()=>{throw Error("Pristup prekinut");}}),/Pristup prekinut/);
await assert.rejects(collectBackup({...options,selected:["vozila"],readCollection:async()=>{throw Error("permission-denied");}}),/permission-denied/);
assert.throws(()=>encodeValue(new Map(),types),/Nepodržan/);
if(process.env.FIRETRACK_TEST_ZIP){
  writeFileSync(process.env.FIRETRACK_TEST_ZIP,zip.content);
  writeFileSync(process.env.FIRETRACK_TEST_ZIP+".xlsx",xlsx.content);
  writeFileSync(process.env.FIRETRACK_TEST_ZIP+".edge.xlsx",makeWorkbook([{name:"List",headers:["Vrijednost"],rows:[["=SUM(1,2)"],["0123"],["Čća & < > \" _x0001_"],["x".repeat(40000)]]},{name:"LIST",headers:["Š"],rows:[]}]));
}
console.log("PROLAZ: odabir, ograničenje na DVD, arhiva, tipovi, pregled, ZIP/XLSX/JSON i odbijanje nepotpune kopije.");
const photo={id:"p",name:"prilog.jpg",width:20,height:30,dataUrl:"data:image/jpeg;base64,AAAA"};
const withPhotos=await collectBackup({...options,selected:["dogadaji"],readCollection:async()=>({docs:[doc(base+"/dogadaji/p",{naziv:"Požar",intervencijaFotoCount:1})]}),readOrg:async path=>doc(path,path===base?{name:"DVD"}:{images:[photo]})});
assert.equal(withPhotos.collections.fotografije.length,1);
assert(backupSheets(withPhotos).find(s=>s.name==="Fotografije (u JSON kopiji)").rows[0].includes("prilog.jpg"));
assert(!JSON.stringify(backupSheets(withPhotos)).includes("data:image"));
assert(new TextDecoder().decode(createBackupFile(withPhotos,"zip").content).includes("Fotografije/1-p/1-prilog.jpg"));
const vehiclePhoto={...photo,id:"v-photo",name:"vozilo.jpg"};
const bothPhotos=await collectBackup({...options,selected:["dogadaji","vozila"],readCollection:async path=>({docs:path.endsWith("/dogadaji")?[doc(base+"/dogadaji/p",{naziv:"Požar",intervencijaFotoCount:1})]:[doc(base+"/vozila/v",{model:"MAN",voziloFotoId:vehiclePhoto.id})]}),readOrg:async path=>doc(path,path===base?{name:"DVD"}:{images:[path.includes("/vozila/")?vehiclePhoto:photo]})});
assert.equal(bothPhotos.collections.fotografije.length,2);
assert(new TextDecoder().decode(createBackupFile(bothPhotos,"zip").content).includes("Fotografije-vozila/2-v/1-vozilo.jpg"));
const withLogo=await collectBackup({...options,selected:["postavke"],readCollection:async path=>({docs:path.endsWith("/postavkeIzvjestaja")?[doc(base+"/postavkeIzvjestaja/pdf",{logo:photo})]:[]})});
assert.equal(withLogo.collections.postavkeIzvjestaja[0].data.logo.dataUrl,photo.dataUrl);
assert(!JSON.stringify(backupSheets(withLogo)).includes("data:image"));
assert(new TextDecoder().decode(createBackupFile(withLogo,"zip").content).includes("Postavke/logo-DVD.jpg"));
