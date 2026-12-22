import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {canStartDeletion,mergeDeletionJobs,isOrgActive} from "../src/pages/superAdminUtils.js";
import {validateDeletionRequest} from "../functions/orgDeletion.js";
test("Brisanje se prikazuje samo deaktiviranom ili prekinutom društvu",()=>{
 const orgs=[{id:"a",name:"DVD A",status:"active"},{id:"b",name:"DVD B",status:"inactive"}];
 const jobs=[{id:"b",orgName:"DVD B",state:"running",leaseUntil:100},{id:"c",orgName:"DVD C",state:"failed"},{id:"d",state:"complete"}];
 const rows=mergeDeletionJobs(orgs,jobs);
 assert.deepEqual(rows.map(o=>o.id),["a","b","c"]);
 assert.equal(isOrgActive(rows[1]),false);
 assert.equal(canStartDeletion(rows[0]),false);assert.equal(canStartDeletion(orgs[1]),true);
 assert.equal(canStartDeletion(rows[1],99),false);assert.equal(canStartDeletion(rows[1],100),true);
 assert.equal(canStartDeletion(rows[2]),true);
});
test("Serverska provjera svih potvrda i SuperAdmin identiteta",()=>{
 const now=1000000,auth={uid:"super",token:{auth_time:now/1000}},valid={orgId:"test",orgName:"DVD Test",confirmation:"OBRIŠI",acknowledged:true};
 assert.deepEqual(validateDeletionRequest(auth,valid,"super",now),{orgId:"test",orgName:"DVD Test"});
 for(const data of [{...valid,orgId:"other/doc"},{...valid,confirmation:"da"},{...valid,acknowledged:false},{...valid,orgName:""}])assert.throws(()=>validateDeletionRequest(auth,data,"super",now));
 assert.throws(()=>validateDeletionRequest({...auth,uid:"admin"},valid,"super",now));
 assert.throws(()=>validateDeletionRequest({...auth,token:{auth_time:0}},valid,"super",now));
 const source=readFileSync("src/components/DeleteOrgDialog.jsx","utf8");
 assert.match(source,/step===1/);assert.match(source,/step===2/);assert.match(source,/step===3/);
 assert.match(source,/typed!==org.name/);assert.match(source,/confirmation!==DELETE_CONFIRMATION/);
 assert.match(source,/allowInactive:true/);
});
