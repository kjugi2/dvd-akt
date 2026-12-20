import test from "node:test";
import assert from "node:assert/strict";
import {level,mayEdit,mayView,mayDelete,cleanPermissions,requiredViews,withRequiredViews,preset,fullPage,KEYS,MODULES} from "../src/pages/permissionsUtils.js";
const member=(permissions={})=>({active:true,role:"member",permissions});
test("Admin ima sva prava; bez pristupa dok se učitava ili je račun ugašen",()=>{
 for(const key of KEYS){assert.equal(level({active:true,role:"admin"},key),3);assert.equal(level({active:false,role:"admin"},key),0);assert.equal(level({loading:true,active:true,role:"admin"},key),0);}
});
test("Stari račun bez dodijeljenih dozvola ne vidi kartice; nepoznata prava se odbacuju",()=>{
 assert.ok(MODULES.every(([key])=>!mayView(member(),key)));
 assert.equal(cleanPermissions({dogadaji:"3",inventar:4,admin:3}).dogadaji,0);
 assert.equal(cleanPermissions({admin:3}).admin,undefined);
});
test("Četiri razine i mapa povezanih kolekcija",()=>{
 const s=member({dogadaji:1,inventar:2,zaduzenja:3,aktivnosti:1});
 assert.ok(mayView(s,"dogadaji"));assert.ok(!mayEdit(s,"dogadaji"));assert.ok(mayEdit(s,"inventar"));assert.ok(!mayDelete(s,"inventar"));
 assert.ok(mayDelete(s,"skladiste"));assert.ok(mayView(s,"aktivnostiKategorije"));assert.ok(mayView(s,"inventure"));
 assert.ok(!mayView(s,"clanovi"));
});
test("Tajnik uređuje liječničke, bez ostalih prava za uređivanje",()=>{
 const s=member(preset("secretary"));
 assert.ok(mayView(s,"clanovi"));assert.ok(mayEdit(s,"lijecnicki"));assert.ok(!mayEdit(s,"clanovi"));assert.ok(!mayView(s,"inventar"));
});
test("Povezani pregledi se prikazuju prije odobrenja, ne daju dodatna prava za uređivanje",()=>{
 const p={zaduzenja:2};
 assert.deepEqual(requiredViews(p).sort(),["inventar","clanovi","vozila","kontrolnaKnjiga","posudbe"].sort());
 const full=member(withRequiredViews(p));assert.ok(fullPage(full,"zaduzenja"));assert.ok(!mayEdit(full,"inventar"));assert.ok(!mayView(full,"atesti"));
 assert.deepEqual(requiredViews({zaduzenja:1}),[]);
});

test("Posudbe imaju vlastite dozvole i zajednički uvid u zalihe",()=>{const p=member(withRequiredViews({posudbe:2}));assert.ok(mayEdit(p,"posudbe"));assert.ok(mayView(p,"zaduzenja"));assert.ok(!mayEdit(p,"zaduzenja"));assert.ok(fullPage(p,"posudbe"));assert.ok(!mayView(member({zaduzenja:3}),"posudbe"));});
