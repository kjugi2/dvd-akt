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
