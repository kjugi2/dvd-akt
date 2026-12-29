import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeApp,deleteApp} from "firebase-admin/app";
import {getFirestore,FieldValue} from "firebase-admin/firestore";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {doc,getDoc,setDoc,updateDoc,deleteDoc,collection,getDocs} from "firebase/firestore";
import {executeOrgDeletion} from "../orgDeletion.js";
if(!/^(127\.0\.0\.1|localhost):\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||""))throw Error("Samo lokalni Firestore emulator.");
const projectId="demo-firetrack",SUPER="super-delete-test";
const rules=readFileSync("firestore.rules","utf8").replace(/request\.auth\.uid == '[^']+'/,"request.auth.uid == '"+SUPER+"'");
const env=await initializeTestEnvironment({projectId,firestore:{rules}});
const app=initializeApp({projectId},"deletion-test"),db=getFirestore(app);
const uidAuth=(uid,seconds=Math.floor(Date.now()/1000))=>({uid,token:{auth_time:seconds}});
const web=uid=>env.authenticatedContext(uid,{email:uid+"@example.test",email_verified:true}).firestore();
const request={orgId:"target",orgName:"DVD Test",confirmation:"OBRIŠI",acknowledged:true};
const worker=(data=request,auth=uidAuth(SUPER),database=db)=>executeOrgDeletion({db:database,auth,data,superUid:SUPER,stamp:()=>FieldValue.serverTimestamp()});
try{
 await env.clearFirestore();
 const seed={
  "orgs/target":{name:"DVD Test",status:"inactive"},
  "orgs/other":{name:"DVD Petrovsko",status:"active"},
  "orgs/other/clanovi/keep":{ime:"Ostaje"},
  "orgs/target/clanovi/p":{ime:"Test"},
  "orgs/target/unknown/parent/futureCollection/a":{value:"nested"},
  "orgs/target/dogadaji/orphan/prilozi/fotografije":{images:[]},
  "orgs/target/inventure/locked/stavke/gen":{rows:[]},
  "orgs/target/accountAudit/a":{action:"test"},
  "userIndex/admin@example.test":{orgId:"target",active:true,role:"admin"},
  "orgs/target/members/admin@example.test":{active:true,role:"admin"},
  "userIndex/admin@example.test/orgMemberships/target":{orgId:"target",active:true,role:"admin"},
  "userIndex/admin@example.test/orgMemberships/other":{orgId:"other",active:true,role:"admin"},
  "orgs/other/members/admin@example.test":{active:true,role:"admin"},
  "userIndex/other@example.test":{orgId:"other",active:true,role:"admin"},
  "orgs/other/members/other@example.test":{active:true,role:"admin"},
 };
 await Promise.all(Object.entries(seed).map(([p,v])=>db.doc(p).set(v)));
 const owner=web(SUPER),admin=web("admin"),other=web("other");
 await assertFails(getDocs(collection(admin,"orgDeletionJobs")));
 await assertFails(setDoc(doc(owner,"orgDeletionJobs","target"),{state:"complete"}));
 await assertFails(deleteDoc(doc(owner,"orgs","target")));
 await assertFails(deleteDoc(doc(admin,"orgs","target")));
 await assertSucceeds(getDoc(doc(owner,"orgs","target","clanovi","p")));
 await assert.rejects(worker(request,uidAuth("admin")),e=>e.code==="permission-denied");
 await assert.rejects(worker(request,uidAuth(SUPER,0)),e=>e.code==="failed-precondition");
 await assert.rejects(worker({...request,orgName:"Krivi"}),e=>e.code==="failed-precondition");
 await assert.rejects(worker({...request,orgId:"other",orgName:"DVD Petrovsko"}),e=>e.code==="failed-precondition");
 await assert.rejects(worker({...request,confirmation:"DA"}),e=>e.code==="invalid-argument");
 // Simulate process failure after parent deletion, leaving unknown descendants behind.
 const broken={collection:db.collection.bind(db),batch:db.batch.bind(db),runTransaction:db.runTransaction.bind(db),recursiveDelete:async ref=>{await ref.delete();throw Error("Prekinuto");}};
 await assert.rejects(worker(request,uidAuth(SUPER),broken),e=>e.code==="internal");
 assert.equal((await db.doc("orgDeletionJobs/target").get()).data().state,"failed");
 assert.equal((await db.doc("orgs/target").get()).exists,false);
 assert.equal((await db.doc("orgs/target/unknown/parent/futureCollection/a").get()).exists,true);
 await assertFails(setDoc(doc(owner,"orgs","target"),{name:"DVD Test",status:"active"}));
 await assertFails(setDoc(doc(owner,"orgs","target","clanovi","new"),{ime:"Ne"}));
 await assertFails(setDoc(doc(admin,"orgs","target","clanovi","new"),{ime:"Ne"}));
 await assertSucceeds(getDoc(doc(other,"orgs","other","clanovi","keep")));
 const result=await worker();
 assert.deepEqual(result,{deleted:true,orgId:"target"});
 for(const p of Object.keys(seed).filter(p=>p.startsWith("orgs/target")||p==="userIndex/admin@example.test"||p==="userIndex/admin@example.test/orgMemberships/target"))assert.equal((await db.doc(p).get()).exists,false,p);
 assert.equal((await db.doc("orgs/other/clanovi/keep").get()).exists,true);
 assert.equal((await db.doc("userIndex/other@example.test").get()).exists,true);
 assert.equal((await db.doc("userIndex/admin@example.test/orgMemberships/other").get()).exists,true);
 const tombstone=(await db.doc("orgDeletionJobs/target").get()).data();
 assert.equal(tombstone.state,"complete");assert.equal(tombstone.orgName,undefined);
 await assert.rejects(worker(),e=>e.code==="failed-precondition");
 // Direct reactivation is blocked while a deletion is running, even by SuperAdmin.
 await db.doc("orgs/locked").set({name:"Locked",status:"deleting"});
 await db.doc("orgDeletionJobs/locked").set({orgName:"Locked",state:"running",leaseUntil:Date.now()+60000,attempt:1});
 await assertFails(updateDoc(doc(owner,"orgs","locked"),{status:"active"}));
 await assertFails(setDoc(doc(owner,"orgs","locked","clanovi","x"),{ime:"X"}));
 await assert.rejects(worker({...request,orgId:"locked",orgName:"Locked"}),e=>e.code==="aborted");
 console.log("PROLAZ: autorizacija, svježa prijava, točan naziv, blokada reaktivacije, oporavak nakon prekida, rekurzivno brisanje nepoznatih i orphan podkolekcija, zadržavanje drugih DVD-ova.");
}finally{await env.cleanup();await deleteApp(app);}
