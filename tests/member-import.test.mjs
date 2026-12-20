import test from "node:test";
import assert from "node:assert/strict";
import {parseMemberImport,partitionMembers,IMPORT_HEADER} from "../src/pages/memberImportUtils.js";
import {filterMembers,memberPayload} from "../src/pages/clanoviUtils.js";
test("Unos praznih polja i više dužnosti",()=>{
 const r=parseMemberImport(IMPORT_HEADER+"\nAna;Test;1.2.2000.;Roditelj;;Operativni član;Član zapovjedništva, Tajnik");
 assert.deepEqual(r.errors,[]);const p=r.rows[0].payload;assert.equal(p.datumRodenja,"2000-02-01");assert.equal(p.oib,"");assert.equal(p.imeRoditelja,"Roditelj");assert.deepEqual(p.duznosti,["Član zapovjedništva","Tajnik"]);
 assert.equal(filterMembers([p],{role:"Tajnik"}).length,1);assert.deepEqual(memberPayload(p).duznosti,p.duznosti);
});
test("Duplikati se preskaču i ne prepisuju, uključujući nedostajući datum",()=>{
 const r=parseMemberImport("Ana;Test;1.2.2000.;;;Član;\nANA;TEST;1.2.2000.;;;Član;\nIvan;Test;;;;Član;");
 assert.deepEqual(r.errors,[]);const results=partitionMembers(r.rows,[{ime:"Ana",prezime:"Test"}]);assert.equal(results.accepted.length,1);assert.equal(results.skipped.length,2);
});
test("Neispravan datum, OIB, obavezna polja i format zaustavljaju unos",()=>{
 const r=parseMemberImport("Ana;Test;31.2.2000.;;;Član;\nAna;Test;;;123;Član;\n;Test;;;;Član;\nNepotpuni redak");assert.equal(r.errors.length,4);assert.equal(r.rows.length,0);
});

import {parseMedicalImport,partitionMedical,MEDICAL_IMPORT_HEADER} from "../src/pages/memberImportUtils.js";
test("Liječnički: točno podudaranje imena i rođenja, bez stvaranja novih članova",()=>{
 const parsed=parseMedicalImport(MEDICAL_IMPORT_HEADER+"\nAna;Test;01.02.2000.;1.3.2025.;1.3.2027.\nIvan;Test;1.2.2000.;1.3.2025.;1.3.2027.");
 assert.deepEqual(parsed.errors,[]);
 const {accepted,skipped}=partitionMedical(parsed.rows,[{id:"a",ime:"Ana",prezime:"Test",datumRodenja:"2000-02-01",duznosti:["Tajnik"]},{id:"b",ime:"Ivan",prezime:"Test",datumRodenja:"2001-02-01"}]);
 assert.equal(accepted.length,1);assert.equal(accepted[0].memberId,"a");assert.equal(accepted[0].payload.lijecnickiDatum,"2025-03-01");assert.equal(accepted[0].payload.lijecnicki,"2027-03-01");assert.equal(skipped[0].reason,"Član nije pronađen");
});
test("Liječnički: ne prepisuje noviji, identičan ili dvostruki zapis",()=>{
 const {rows}=parseMedicalImport("Ana;Test;01.02.2000.;1.3.2025.;1.3.2027.");
 const person={id:"a",ime:"Ana",prezime:"Test",datumRodenja:"2000-02-01"};
 assert.equal(partitionMedical(rows,[{...person,lijecnicki:"2028-03-01"}]).skipped[0].reason,"Postoji noviji zapis");
 assert.equal(partitionMedical(rows,[{...person,lijecnicki:"2027-03-01",lijecnickiDatum:"2025-03-01"}]).skipped[0].reason,"Već spremljeno");
 assert.equal(partitionMedical(rows,[person,{...person,id:"b"}]).skipped[0].reason,"Više podudaranja");
 assert.equal(partitionMedical([...rows,...rows],[person]).accepted.length,0);
 assert.equal(parseMedicalImport("Ana;Test;1.2.2000.;1.3.2027.;1.3.2025.").errors.length,1);
});
