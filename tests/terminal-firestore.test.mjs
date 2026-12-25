// Run only against the isolated demo emulator.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {collection,doc,getDoc,getDocs,setDoc,deleteDoc,updateDoc,serverTimestamp,writeBatch} from "firebase/firestore";
import {recordTerminalPresence} from "../src/services/terminal.js";
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules:readFileSync("firestore.rules","utf8")}});
const ref=(db,org,col,id)=>doc(db,"orgs",org,col,id);
const client=email=>env.authenticatedContext(email,{email,email_verified:true}).firestore();
const session=(email,clanId,role="member")=>({orgId:"a",active:true,role,clanId,permissions:{terminal:2},user:{uid:email,email}});
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();
  for(const org of ["a","b"]){
   await setDoc(doc(db,"orgs",org),{status:"active"});
   for(const clan of ["x","y"])await setDoc(ref(db,org,"clanovi",clan),{ime:clan});
  }
  for(const [email,org,clanId,role,terminal] of [["x@example.test","a","x","member",2],["y@example.test","a","y","member",1],["none@example.test","a","x","member",0],["unlinked@example.test","a","","member",2],["admin@example.test","a","y","admin",3],["other@example.test","b","x","admin",3]]){
    const base={email,active:true,role,fullName:email};
    await setDoc(doc(db,"userIndex",email),{...base,orgId:org});
    await setDoc(ref(db,org,"members",email),{...base,clanId,permissions:{terminal}});
  }
 });
 const email="x@example.test",db=client(email),x=session(email,"x"),admin=client("admin@example.test"),viewer=client("y@example.test");
 const state=ref(db,"a","terminalPresence","x");
 await assertFails(getDocs(collection(env.unauthenticatedContext().firestore(),"orgs","a","terminalPresence")));
 await assert.rejects(recordTerminalPresence(db,x,false),/Nema otvorenog/);
 const concurrent=await Promise.allSettled([recordTerminalPresence(db,x,true,"Pregled"),recordTerminalPresence(db,x,true,"Pregled")]);
 assert.equal(concurrent.filter(r=>r.status==="fulfilled").length,1,JSON.stringify(concurrent));
 assert.equal((await getDoc(state)).data().inside,true);
 await assertSucceeds(getDoc(ref(viewer,"a","terminalPresence","x")));
 await assertFails(getDocs(collection(viewer,"orgs","a","terminalLog")));
 await assertFails(getDocs(collection(client("other@example.test"),"orgs","a","terminalPresence")));
 await assertFails(getDoc(ref(client("none@example.test"),"a","terminalPresence","x")));
 await assertFails(recordTerminalPresence(viewer,session("y@example.test","y"),true));
 await assertFails(recordTerminalPresence(db,session(email,"y"),true));
 await assertFails(updateDoc(state,{inside:false,at:serverTimestamp()}));
 const forged=ref(db,"a","terminalLog","forged");
 await assertFails(setDoc(forged,{clanId:"x",uid:email,actorEmail:email,inside:false,at:serverTimestamp(),reason:""}));
 const batch=writeBatch(db);
 batch.set(forged,{clanId:"x",uid:email,actorEmail:"other@example.test",inside:false,at:serverTimestamp(),reason:""});
 batch.set(state,{clanId:"x",uid:email,inside:false,at:serverTimestamp(),logId:"forged"});
 await assertFails(batch.commit());
 await assertSucceeds(recordTerminalPresence(db,x,false));
 await assert.rejects(recordTerminalPresence(db,x,false),/Nema otvorenog/);
 const logs=await assertSucceeds(getDocs(collection(admin,"orgs","a","terminalLog")));assert.equal(logs.size,2);
 await assertFails(deleteDoc(logs.docs[0].ref));
 await assertFails(deleteDoc(ref(admin,"a","terminalPresence","x")));
 console.log("PROLAZ: atomarni dolazak i odlazak, istodobni unos, nepromjenjiv dnevnik i izolacija DVD-a.");
}finally{await env.cleanup();}
