import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {withHouseEntryCategory,isHouseEntryCategory,HOUSE_ENTRY_CATEGORY_ID,HOUSE_ENTRY_CATEGORY_NAME,eventExtraFields,filterEvents,interventionKindLabel,interventionBreakdown,eventGroup} from "../src/pages/dogadajiUtils.js";
test("Vrsta događaja ulazak odmah je dostupna i bez dokumenta u bazi, bez duplikata postojećeg kataloga",()=>{
 const categories=withHouseEntryCategory([]);
 assert.equal(categories[0].id,HOUSE_ENTRY_CATEGORY_ID);
 assert.equal(categories[0].naziv,HOUSE_ENTRY_CATEGORY_NAME);
 assert.equal(eventGroup({aktivnostKategorijaId:HOUSE_ENTRY_CATEGORY_ID},categories),"houseEntry");
 const existing={id:"old",naziv:HOUSE_ENTRY_CATEGORY_NAME,vrstaDogadaja:"activity"};
 assert.deepEqual(withHouseEntryCategory([existing]),[existing]);
 assert.ok(isHouseEntryCategory(existing));
});
test("Razlog ulaska je slobodan obavezan tekst; broj dojavnice je opcionalan i čuva početne nule",()=>{
 assert.throws(()=>eventExtraFields("activity",true,{razlogUlaska:"  "}),/razlog ulaska/);
 assert.equal(eventExtraFields("activity",true,{razlogUlaska:"  Pregled opreme  "}).razlogUlaska,"Pregled opreme");
 assert.deepEqual(eventExtraFields("intervention",false,{brojDojavnice:" 001/2026 ",intervencijaVrsta:"internal"}),{brojDojavnice:"001/2026",intervencijaVrsta:"internal",razlogUlaska:""});
 assert.equal(eventExtraFields("intervention",false,{}).brojDojavnice,"");
 assert.throws(()=>eventExtraFields("intervention",false,{intervencijaVrsta:"unknown"}));
 assert.equal(eventExtraFields("activity",false,{brojDojavnice:"001",intervencijaVrsta:"real"}).intervencijaVrsta,"");
});
test("Prave, interne i neoznačene intervencije filtriraju se odvojeno; stari zapisi nisu preklasificirani",()=>{
 const rows=[{id:"1",vrstaDogadaja:"intervention",intervencijaVrsta:"real",brojDojavnice:"001/2026"},{id:"2",vrstaDogadaja:"intervention",intervencijaVrsta:"internal"},{id:"3",tip:"Intervencija"},{id:"4",vrstaDogadaja:"activity",aktivnostKategorijaId:HOUSE_ENTRY_CATEGORY_ID,razlogUlaska:"Kontrola radija"}];
 assert.deepEqual(interventionBreakdown(rows),{real:1,internal:1,unmarked:1});
 assert.equal(interventionKindLabel(rows[2]),"Nije označeno");
 assert.deepEqual(filterEvents(rows,{interventionType:"internal"}).map(r=>r.id),["2"]);
 assert.deepEqual(filterEvents(rows,{interventionType:"unmarked"}).map(r=>r.id),["3"]);
 assert.deepEqual(filterEvents(rows,{query:"001/2026"}).map(r=>r.id),["1"]);
 assert.deepEqual(filterEvents(rows,{query:"radija"}).map(r=>r.id),["4"]);
});
test("Obrazac, popis i PDF koriste nove oznake",()=>{
 const page=readFileSync("src/pages/Dogadaji.jsx","utf8");
 assert.match(page,/\+ Dodaj događaj\/intervenciju/);
 assert.doesNotMatch(page,/\+ Intervencija<\/button>/);
 assert.match(page,/placeholder="Naziv intervencije, vježba"/);
 assert.match(page,/Broj dojavnice \(neobavezno\)/);
 assert.match(page,/Razlog ulaska \*/);
 const report=readFileSync("src/services/interventionReport.js","utf8");
 assert.match(report,/"Broj dojavnice: "\+display\(event.brojDojavnice\)/);
 assert.match(report,/interventionKindLabel\(event\)/);
});
