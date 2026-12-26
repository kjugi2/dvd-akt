import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {doc,getDoc,setDoc,serverTimestamp,getDocs,collection,updateDoc} from "firebase/firestore";
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules:readFileSync("firestore.rules","utf8")}});
const client=id=>env.authenticatedContext(id,{email:id+"@example.test",email_verified:true}).firestore();
const pref=(db,org,id)=>doc(db,"orgs",org,"memberHomePreferences",id);
const value=()=>({shortcuts:["trips","ownGear"],cards:["statistics"],updatedAt:serverTimestamp()});
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  for(const org of ["a","b"])await setDoc(doc(db,"orgs",org),{status:"active"});
  for(const [id,org,active] of [["x","a",true],["y","a",true],["z","b",true],["disabled","a",false]]){
   const record={email:id+"@example.test",role:"member",fullName:id,active};
   await setDoc(doc(db,"userIndex",record.email),{...record,orgId:org});
   await setDoc(doc(db,"orgs",org,"members",record.email),{...record,permissions:{}});
  }
 });
 const x=client("x");
 await assertSucceeds(setDoc(pref(x,"a","x"),value()));
 assert.deepEqual((await getDoc(pref(x,"a","x"))).data().shortcuts,["trips","ownGear"]);
 await assertSucceeds(setDoc(pref(x,"a","x"),{...value(),shortcuts:[],cards:[]}));
 await assertFails(setDoc(pref(x,"a","x"),{...value(),permissions:{puniPrikaz:3}}));
 await assertFails(setDoc(pref(x,"a","x"),{...value(),shortcuts:["unknown"]}));
 await assertFails(getDoc(pref(client("y"),"a","x")));
 await assertFails(setDoc(pref(x,"a","y"),value()));
 await assertFails(setDoc(pref(x,"b","x"),value()));
 await assertFails(setDoc(pref(client("disabled"),"a","disabled"),value()));
 await assertFails(getDocs(collection(x,"orgs","a","memberHomePreferences")));
 await assertFails(updateDoc(doc(x,"orgs","a","members","x@example.test"),{permissions:{puniPrikaz:3}}));
 console.log("PROLAZ: privatni raspored, odvojene dozvole, izolacija društava.");
}finally{await env.cleanup();}
