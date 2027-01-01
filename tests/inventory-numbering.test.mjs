import test from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_INVENTORY_PREFIXES,NUMERIC_COUNTER,normalizePrefix,normalizeNumberingSettings,validateNumberingSettings,inventorySeries,formatInventoryNumber,nextInventoryNumber} from "../src/pages/inventoryNumbering.js";
import {mayView,mayEdit} from "../src/pages/permissionsUtils.js";
test("Zadani prefiksi ostaju, prilagođeni prefiksi i brojevi bez slova imaju predvidljiv format",()=>{
 assert.equal(nextInventoryNumber("Armature",{A:9}),"A010");
 assert.equal(nextInventoryNumber("Cijevi",{"CIJ-":2},{Cijevi:"CIJ-"}),"CIJ-003");
 assert.equal(nextInventoryNumber("Alati",{[NUMERIC_COUNTER]:22},{Alati:""}),"023");
 assert.equal(nextInventoryNumber("Alati",{},{}),"AL001");
 assert.equal(formatInventoryNumber("A",1001),"A1001");
});
test("Kategorije s istim prefiksom dijele brojač; vraćanje starog nastavlja njegovo numeriranje",()=>{
 const settings={...DEFAULT_INVENTORY_PREFIXES,Armature:"DVD-",Cijevi:"DVD-"};
 assert.deepEqual(inventorySeries("Armature",settings),inventorySeries("Cijevi",settings));
 assert.equal(nextInventoryNumber("Armature",{"DVD-":15,A:45},settings),"DVD-016");
 assert.equal(nextInventoryNumber("Armature",{"DVD-":15,A:45},DEFAULT_INVENTORY_PREFIXES),"A046");
 assert.equal(inventorySeries("Alati",{Alati:""}).key,NUMERIC_COUNTER);
 assert(!/^__.*__$/.test(NUMERIC_COUNTER),"Firestore ne dopušta rezervirane ID-eve dokumenata");
 assert(!NUMERIC_COUNTER.includes("/"));
 assert.throws(()=>normalizePrefix(NUMERIC_COUNTER));
});
test("Prihvaćaju se samo sigurni prefiksi, puna konfiguracija i postojeće kategorije",()=>{
 assert.equal(normalizePrefix(" vat- "),"VAT-");
 assert.equal(normalizePrefix(""),"");
 for(const bad of ["A/","A_","2A","AA-B","Š","ABCDEFGHI","-","__numeric__",null,123])assert.throws(()=>normalizePrefix(bad));
 assert.throws(()=>validateNumberingSettings({Armature:"A"}));
 assert.throws(()=>validateNumberingSettings({...DEFAULT_INVENTORY_PREFIXES,Armature:"A/"}));
 assert.throws(()=>inventorySeries("nepoznato",{}));
 assert.equal(validateNumberingSettings({...DEFAULT_INVENTORY_PREFIXES,Armature:"ml-"}).Armature,"ML-");
 assert.equal(normalizeNumberingSettings({Armature:"A/",Cijevi:""}).Armature,"A");
 assert.equal(normalizeNumberingSettings({Armature:"A/",Cijevi:""}).Cijevi,"");
});
test("Postavke su ograničene na prava inventure i nedostupne u načinu rada podmlatka",()=>{
 const viewer={active:true,role:"member",permissions:{inventar:1}},editor={...viewer,permissions:{inventar:2}};
 assert(mayView(viewer,"inventarPostavke"));assert(!mayEdit(viewer,"inventarPostavke"));
 assert(mayEdit(editor,"inventarPostavke"));assert(!mayView({...editor,orgType:"youth"},"inventarPostavke"));
});
