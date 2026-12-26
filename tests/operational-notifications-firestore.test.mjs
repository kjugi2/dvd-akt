import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {collection,doc,getDoc,getDocs,setDoc,serverTimestamp} from "firebase/firestore";
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules:readFileSync("firestore.rules","utf8")}});
const client=id=>env.authenticatedContext(id,{email:id+"@example.test",email_verified:true}).firestore();
const settings=(db,org,type="loans")=>doc(db,"orgs",org,"operationalNoticeSettings",type);
const item=(db,org,email)=>doc(db,"orgs",org,"operationalInbox",email,"items","receipt");
const value=()=>({commander:true,storekeeper:true,accounts:[],push:true,updatedAt:serverTimestamp()});
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  for(const org of ["a","b"])await setDoc(doc(db,"orgs",org),{status:"active"});
  for(const [id,org,role,active] of [["admin","a","admin",true],["x","a","member",true],["y","a","member",true],["z","b","admin",true],["disabled","a","member",false]]){
   const record={email:id+"@example.test",role,fullName:id,active};
   await setDoc(doc(db,"userIndex",record.email),{...record,orgId:org});
   await setDoc(doc(db,"orgs",org,"members",record.email),{...record,permissions:{}});
  }
  await setDoc(item(db,"a","x@example.test"),{category:"loans",title:"Nova posudba opreme",module:"posudbe",push:true,at:serverTimestamp()});
  await setDoc(item(db,"a","disabled@example.test"),{category:"loans",title:"Nova posudba opreme",module:"posudbe",push:true,at:serverTimestamp()});
 });
 const admin=client("admin"),x=client("x"),other=client("z");
 await assertSucceeds(setDoc(settings(admin,"a"),value()));
 await assertSucceeds(getDoc(settings(admin,"a")));
 await assertFails(setDoc(settings(x,"a"),value()));
 await assertFails(getDoc(settings(x,"a")));
 await assertFails(setDoc(settings(other,"a"),value()));
 await assertFails(setDoc(settings(admin,"a","unknown"),value()));
 await assertFails(setDoc(settings(admin,"a"),{...value(),extra:true}));
 await assertSucceeds(getDoc(item(x,"a","x@example.test")));
 await assertSucceeds(getDocs(collection(x,"orgs","a","operationalInbox","x@example.test","items")));
 await assertFails(getDoc(item(client("y"),"a","x@example.test")));
 await assertFails(getDoc(item(other,"a","x@example.test")));
 await assertFails(getDoc(item(client("disabled"),"a","disabled@example.test")));
 await assertFails(setDoc(item(x,"a","x@example.test"),{title:"fake"}));
 await assertFails(setDoc(item(admin,"a","x@example.test"),{title:"fake"}));
 console.log("PROLAZ: samo administrator mijenja primatelje; privatni, nepromjenjivi server-side zapisi.");
}finally{await env.cleanup();}
