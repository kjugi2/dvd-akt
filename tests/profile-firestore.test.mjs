// Run only against the isolated demo emulator.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {collection,doc,getDoc,getDocs,setDoc,updateDoc,query,where,serverTimestamp} from "firebase/firestore";
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules:readFileSync("firestore.rules","utf8")}});
const ref=(db,org,col,id)=>doc(db,"orgs",org,col,id);
const client=(email,verified=true)=>env.authenticatedContext(email,{email,email_verified:verified}).firestore();
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();
  for(const org of ["a","b"]) {
    await setDoc(doc(db,"orgs",org),{status:"active"});
    for(const id of ["x","y"]) {
      await setDoc(ref(db,org,"clanovi",id),{ime:id,telefon:"",lijecnicki:"2027-01-01"});
      await setDoc(ref(db,org,"zaduzenja",id),{clanId:id,naziv:"Oprema"});
    }
  }
  for(const [email,clanId,active] of [["x@example.test","x",true],["disabled@example.test","x",false],["unlinked@example.test","",true]]){
    const base={email,active,role:"member",fullName:"Član"};
    await setDoc(doc(db,"userIndex",email),{...base,orgId:"a"});
    await setDoc(ref(db,"a","members",email),{...base,clanId,permissions:{}});
  }
 });
 const db=client("x@example.test");
 await assertSucceeds(getDoc(ref(db,"a","clanovi","x")));
 await assertFails(getDoc(ref(db,"a","clanovi","y")));
 await assertFails(getDoc(ref(db,"b","clanovi","x")));
 await assertFails(getDocs(collection(db,"orgs","a","clanovi")));
 await assertSucceeds(updateDoc(ref(db,"a","clanovi","x"),{telefon:"+385 91 1234567",updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(ref(db,"a","clanovi","x"),{ime:"Drugo",updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(ref(db,"a","clanovi","x"),{lijecnicki:"2029-01-01",updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(ref(db,"a","clanovi","y"),{telefon:"123",updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(ref(db,"a","clanovi","x"),{telefon:"abc",updatedAt:serverTimestamp()}));
 const assignments=collection(db,"orgs","a","zaduzenja");
 const own=await assertSucceeds(getDocs(query(assignments,where("clanId","==","x"))));
 assert.equal(own.size,1);
 await assertFails(getDocs(assignments));
 await assertFails(getDocs(query(assignments,where("clanId","==","y"))));
 await assertFails(getDoc(ref(db,"b","zaduzenja","x")));
 await assertFails(updateDoc(ref(db,"a","zaduzenja","x"),{naziv:"Promjena"}));
 for(const denied of [client("disabled@example.test"),client("unlinked@example.test"),client("x@example.test",false)]){
  await assertFails(getDoc(ref(denied,"a","clanovi","x")));
  await assertFails(getDoc(ref(denied,"a","zaduzenja","x")));
 }
 console.log("PROLAZ: vlastiti član, telefon i zaduženja; tuđi podaci i ovlasti ostaju zaštićeni.");
}finally{await env.cleanup();}
