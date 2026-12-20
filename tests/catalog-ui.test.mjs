import test from "node:test";
import assert from "node:assert/strict";
import {activityGroups,uniqueNames,references,atestDraft,atestPayload,atestName,atestRows,TYPES,catalogKey} from "../src/pages/catalogUtils.js";
test("Katalog normalizira razmake i dijakritike te uklanja duplikate",()=>{
 assert.equal(catalogKey("  Vatrogasna  vježba "),"vatrogasna vjezba");
 assert.deepEqual(uniqueNames("Vježba\nVjezba\nIntervencija"),["Vježba","Intervencija"]);
});
test("Povezani događaji računaju se jednom po stavci",()=>{
 const r=references([{oprema:["a","a",{id:"b"}],aktivnostKategorijaId:"c",aktivnostId:"d"},{oprema:["a"]}]);
 assert.equal(r.equipment.get("a"),2);assert.equal(r.equipment.get("b"),1);assert.equal(r.categories.get("c"),1);assert.equal(r.activities.get("d"),1);
});
test("Aktivnosti bez kategorije ostaju vidljive",()=>{
 const g=activityGroups([{id:"a",naziv:"Vježbe"}],[{id:"b",kategorijaId:"a"},{id:"c",kategorijaId:"deleted"}]);
 assert.equal(g[0].items[0].id,"b");assert.equal(g[1].items[0].id,"c");
});
test("Uređivanje atesta ne udvostručuje oznaku aparata ili boce",()=>{
 const x={vrsta:TYPES.APARAT,naziv:"Aparat (S-9)",aparatTip:"S",aparatKg:"9"};
 assert.equal(atestName(atestDraft(x)),x.naziv);
 assert.equal(atestPayload(atestDraft({...x,nazivRaw:"Aparat"})).naziv,x.naziv);
 const b={vrsta:TYPES.IA_BOCA,naziv:"Boca (čelična, 6.8L)",bocaTip:"celicna",bocaVolumenL:"6.8"};
 assert.equal(atestName(atestDraft(b)),b.naziv);
});
test("Prazan datum starog atesta ne dobiva današnji datum i nepoznat datum ostaje sačuvan",()=>{
 const old={vrsta:TYPES.OSTALO,naziv:"Oprema",vrijediDoYMD:"nepoznato"};
 const d=atestDraft(old);assert.equal(d.atestDatumYMD,"");assert.equal(d.vrijediDoYMD,"");
 assert.equal("vrijediDoYMD" in atestPayload(d,old),false);
});
test("Atest provjerava pozitivne količine i datume",()=>{
 const d=atestDraft();assert.throws(()=>atestPayload({...d,aparatKg:"9abc"}));
 assert.throws(()=>atestPayload({...d,aparatKg:"9",atestDatumYMD:"2026-12-20",vrijediDoYMD:"2026-12-19"}));
 assert.equal(atestPayload({...d,aparatKg:"9,5"}).aparatKg,"9.5");
});
test("Rokovi atesta sortiraju istekle, skore, važeće i bez datuma",()=>{
 const rows=atestRows([{id:"a",vrijediDoYMD:"2028-01-01"},{id:"b",vrijediDoYMD:"2026-12-01"},{id:"c"},{id:"d",vrijediDoYMD:"2026-12-31"}],"2026-12-20");
 assert.deepEqual(rows.map(a=>a.id),["b","d","a","c"]);
});
