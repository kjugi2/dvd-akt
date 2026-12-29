import test from "node:test";
import assert from "node:assert/strict";
import {membershipIndexes,confirmedMembership,preferredMembership,activeMembership} from "../src/services/orgMemberships.js";
import {loginDestination} from "../src/pages/loginUtils.js";
const a={orgId:"a",active:true,role:"admin"},b={orgId:"b",active:true,role:"member"};
const rows=[{...a,orgName:"DVD A"},{...b,orgName:"DVD B"}];
test("Legacy i novi indeksi zajedno; scoped inactive uvijek nadjača stari aktivni indeks",()=>{
 assert.deepEqual(membershipIndexes(a,[{id:"b",data:b}]),[a,b]);
 assert.deepEqual(membershipIndexes(a,[{id:"a",data:{...a,active:false}},{id:"b",data:b}]),[b]);
 assert.deepEqual(membershipIndexes(a,[{id:"b",data:a}]),[a]);
 assert.equal(confirmedMembership(a,{active:true,role:"member"},{status:"active"}),false);
 assert.equal(confirmedMembership(a,{active:true,role:"admin"},{status:"inactive"}),false);
 assert.equal(confirmedMembership(a,{active:true,role:"admin"},{status:"active"}),true);
});
test("Primarno društvo je preferencija, nikada ovlast niti automatska prijava u dva DVD-a",()=>{
 assert.equal(preferredMembership(rows,"b","a"),"b");
 assert.equal(preferredMembership(rows,"x","a"),"a");
 assert.equal(preferredMembership([rows[1]],"a","a"),"b");
 assert.equal(activeMembership(rows),null);
 assert.equal(activeMembership(rows,{selected:"a",requested:"b"}),rows[1]);
 assert.equal(activeMembership(rows,{requested:"x"}),null);
 assert.equal(activeMembership(rows,{selected:"a",chooser:true}),null);
 assert.equal(activeMembership([rows[0]]),rows[0]);
 assert.equal(activeMembership([rows[1]],{requested:"a",selected:"a"}),rows[1]);
 assert.equal(loginDestination("b",false,"/app/b/obavijesti"),"/app/b/obavijesti");
 assert.equal(loginDestination("a",false,"/app/b/obavijesti"),"/app/a");
});
