import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {collection,doc,getDocFromServer,getDocsFromServer,setDoc,updateDoc,deleteDoc,serverTimestamp,writeBatch} from "firebase/firestore";
import {createPlanningService} from "../src/services/planning.js";
import {basePlanningForm,taskForm,planningPayload,taskPayload,planningTaskId} from "../src/pages/planningUtils.js";
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error("Test pokreni samo kroz Firestore Emulator.");
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules:readFileSync("firestore.rules","utf8")}});
const org="plan-test",email=id=>id+"@example.test",name=id=>id+" Test",rec=(db,collection,id,orgId=org)=>doc(db,"orgs",orgId,collection,id),auth=id=>env.authenticatedContext(id,{email:email(id),email_verified:true}).firestore();
const get=async(db,c,id)=>{const s=await getDocFromServer(rec(db,c,id));return {id:s.id,...s.data()};};
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();
  for(const id of [org,"other"])await setDoc(doc(db,"orgs",id),{name:id,status:"active"});
  for(const [id,role,permissions,oid] of [
   ["admin","admin",{},org],["a","member",{prijedlozi:2,zadaci:1},org],["b","member",{prijedlozi:2},org],["manager","member",{prijedlozi:3,zadaci:2,clanovi:1},org],["reviewer","member",{prijedlozi:3},org],["other","admin",{},"other"],["none","member",{},org]]){
   const common={email:email(id),fullName:name(id),role,active:true};
   await setDoc(doc(db,"userIndex",email(id)),{...common,orgId:oid});
   await setDoc(rec(db,"members",email(id),oid),{...common,permissions,clanId:id});
   await setDoc(rec(db,"clanovi",id,oid),{ime:id,prezime:"Test"});
  }
 });
 const admin=auth("admin"),a=auth("a"),b=auth("b"),m=auth("manager"),reviewer=auth("reviewer"),other=auth("other"),none=auth("none");
 const sa=createPlanningService(a),sm=createPlanningService(m);
 const form={...basePlanningForm(),title:"Kupiti novu pilu",description:"Za vozilo",quantity:"1 kom",cost:"400"};
 const id=await sa.saveProposal(org,"a",name("a"),form),p=await get(a,"prijedlozi",id);
 await assert.rejects(()=>createPlanningService(b).saveProposal(org,"b",name("b"),form,p));
 await assertFails(updateDoc(rec(b,"prijedlozi",id),{title:"Tuđe",updatedBy:"b",updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(rec(a,"prijedlozi",id),{status:"Prihvaćen",updatedBy:"a",updatedAt:serverTimestamp()}));
 await assertFails(sa.saveProposal(org,"a","Lažni autor",form));
 await assertFails(getDocFromServer(rec(other,"prijedlozi",id)));await assertFails(getDocFromServer(rec(none,"prijedlozi",id)));
 await sa.saveProposal(org,"a",name("a"),{...form,title:"Nabaviti motornu pilu"},p);
 const updated=await get(a,"prijedlozi",id);assert.equal(updated.title,"Nabaviti motornu pilu");
 await assert.rejects(()=>sm.decision(org,"manager",p,{status:"Prihvaćen"}),/izmijenjen/); // stale transaction
 console.log("OK: Predaja, uređivanje vlastitog prijedloga, autor, stari zapis i odvajanje DVD-ova.");
 const task={...taskForm(updated),assigneeId:"a",due:"2027-01-15"};
 await assertFails(sa.saveTask(org,"a",name("a"),task,[{id:"a",ime:"a",prezime:"Test"}]));
 await assertFails(createPlanningService(reviewer).convert(org,"reviewer",name("reviewer"),updated,task,[{id:"a",ime:"a",prezime:"Test"}]));
 await assertFails(updateDoc(rec(m,"prijedlozi",id),{status:"U zadacima",taskId:planningTaskId(id),updatedBy:"manager",updatedAt:serverTimestamp()}));
 const forged={...taskPayload(task,[{id:"a",ime:"a",prezime:"Test"}]),proposalId:id,authorName:name("manager"),createdBy:"manager",updatedBy:"manager",createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
 await assertFails(setDoc(rec(m,"zadaci",planningTaskId(id)),forged)); // unpaired
 await assertFails(setDoc(rec(m,"zadaci",planningTaskId(id)),{...forged,proposalId:""}));
 const members=[{id:"a",ime:"a",prezime:"Test"}];
 const results=await Promise.allSettled([sm.convert(org,"manager",name("manager"),updated,task,members),sm.convert(org,"manager",name("manager"),updated,task,members)]);
 assert.equal(results.filter(x=>x.status==="fulfilled").length,1);
 const taskId=planningTaskId(id),approved=await get(a,"prijedlozi",id),created=await get(a,"zadaci",taskId);
 assert.equal(approved.taskId,taskId);assert.equal(approved.status,"U zadacima");assert.equal(created.proposalId,id);assert.equal(created.assigneeId,"a");
 await assertFails(deleteDoc(rec(admin,"zadaci",taskId)));await assertFails(deleteDoc(rec(admin,"prijedlozi",id)));
 await assertFails(updateDoc(rec(a,"zadaci",taskId),{status:"Dovršeno",updatedBy:"a",updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(rec(m,"zadaci",taskId),{proposalId:"",updatedBy:"manager",updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(rec(m,"zadaci",taskId),{assigneeId:"other",assigneeName:"other Test",updatedBy:"manager",updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(rec(m,"zadaci",taskId),{assigneeName:"Lažna osoba",updatedBy:"manager",updatedAt:serverTimestamp()}));
 await sm.saveTask(org,"manager",name("manager"),{...task,status:"Dovršeno",completion:"Nabavljeno"},members,created);
 assert.equal((await get(a,"zadaci",taskId)).status,"Dovršeno");
 const standalone=await sm.saveTask(org,"manager",name("manager"),{...task,assigneeId:""},[]);
 await assertFails(deleteDoc(rec(m,"zadaci",standalone)));await assertSucceeds(deleteDoc(rec(admin,"zadaci",standalone)));
 console.log("OK: Pretvaranje je atomsko i jedinstveno, poveznice zaštićene, pregled ne daje pisanje; zadatak se može dovršiti.");
 const p2id=await sa.saveProposal(org,"a",name("a"),form),p2=await get(a,"prijedlozi",p2id);await sa.withdraw(org,"a",p2);
 assert.equal((await get(a,"prijedlozi",p2id)).status,"Povučen");
 const p3id=await sa.saveProposal(org,"a",name("a"),form),p3=await get(a,"prijedlozi",p3id);
 await createPlanningService(reviewer).decision(org,"reviewer",p3,{status:"Odbijen",decisionNote:"Nije u planu"});
 assert.equal((await get(a,"prijedlozi",p3id)).decisionNote,"Nije u planu");
 const batch=writeBatch(admin);batch.update(doc(admin,"userIndex",email("b")),{updatedAt:serverTimestamp()});batch.update(rec(admin,"members",email("b")),{permissions:{prijedlozi:2,zadaci:1},updatedAt:serverTimestamp()});await assertSucceeds(batch.commit());
 console.log("PROLAZ: Prijedlozi, zadaci, obrada, dozvole, poveznice i istodobni unos.");
}finally{await env.cleanup();}
