import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {doc,collection,getDoc,getDocs,setDoc,serverTimestamp,writeBatch} from "firebase/firestore";
import {saveAccountAccess,recordFirstLogin} from "../src/services/accountAccess.js";
import {readMemberships} from "../src/services/orgMemberships.js";
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error("Pokreni samo u emulatoru.");
const SUPER="superadmin-test";
const rules=readFileSync("firestore.rules","utf8").replace(/request\.auth\.uid == '[^']+'/, "request.auth.uid == '"+SUPER+"'");
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules}});
const email=id=>id+"@example.test",user=id=>env.authenticatedContext(id,{email:email(id),email_verified:true}).firestore();
const actor=(id,isSuperAdmin=false)=>({uid:id,email:email(id),isSuperAdmin});
const member=(db,org,id)=>doc(db,"orgs",org,"members",email(id));
const index=(db,org,id)=>doc(db,"userIndex",email(id),"orgMemberships",org);
const root=(db,id)=>doc(db,"userIndex",email(id));
const form=(id,role,clanId,active=true)=>({email:email(id),fullName:id,role,clanId,active,permissions:{dogadaji:1}});
const save=(db,who,org,f,original=null,bootstrap=false)=>saveAccountAccess(db,{actor:who,orgId:org,form:f,original,bootstrap});
const current=async(db,org,id)=>({...((await getDoc(member(db,org,id))).data()),id:email(id)});
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  for(const id of ["a","b","c"]){
   await setDoc(doc(db,"orgs",id),{name:"DVD "+id,status:"active"});
   await setDoc(doc(db,"orgs",id,"clanovi","p-"+id),{ime:"Član",prezime:id});
   await setDoc(doc(db,"orgs",id,"dogadaji","x"),{naziv:id});
  }
  for(const [id,org] of [["both","a"],["adminb","b"],["adminc","c"]]){
   const base={email:email(id),fullName:id,role:"admin",active:true};
   await setDoc(root(db,id),{...base,orgId:org});
   await setDoc(member(db,org,id),{...base,permissions:{},clanId:"p-"+org});
  }
 });
 const superDb=user(SUPER),both=user("both"),adminb=user("adminb"),adminc=user("adminc");
 // Local admin adds existing global e-mail without changing any grant in the other DVD.
 await save(adminb,actor("adminb"),"b",form("both","admin","p-b"));
 assert.deepEqual((await readMemberships(both,email("both"))).map(x=>x.orgId).sort(),["a","b"]);
 await assertSucceeds(getDocs(collection(both,"orgs","a","clanovi")));
 await assertSucceeds(getDocs(collection(both,"orgs","b","clanovi")));
 await assertFails(getDocs(collection(both,"orgs","c","clanovi")));
 await assertFails(getDoc(root(adminb,"both")));
 await assertFails(getDocs(collection(adminb,"userIndex",email("both"),"orgMemberships")));
 await assertFails(getDoc(index(adminb,"a","both")));
 await assertSucceeds(getDoc(index(adminb,"b","both")));
 // Primary preference cannot be used to grant access, or edited for another user.
 const pref=doc(both,"accountOrgPreferences","both");
 await assertSucceeds(setDoc(pref,{primaryOrgId:"b",updatedAt:serverTimestamp()}));
 await assertFails(setDoc(pref,{primaryOrgId:"c",updatedAt:serverTimestamp()}));
 await assertFails(setDoc(doc(adminb,"accountOrgPreferences","both"),{primaryOrgId:"b",updatedAt:serverTimestamp()}));
 // Separate role and first login for each DVD.
 await recordFirstLogin(both,"a",email("both"));await recordFirstLogin(both,"b",email("both"));
 assert.ok((await getDoc(member(both,"a","both"))).data().firstLoginAt);
 assert.ok((await getDoc(member(both,"b","both"))).data().firstLoginAt);
 await save(adminb,actor("adminb"),"b",form("both","member","p-b"),await current(adminb,"b","both"));
 await assertFails(getDocs(collection(both,"orgs","b","clanovi")));
 await assertSucceeds(getDocs(collection(both,"orgs","b","dogadaji")));
 await assertSucceeds(getDocs(collection(both,"orgs","a","clanovi")));
 // Revocation in one DVD not another. Scoped false must override stale legacy true.
 await save(adminb,actor("adminb"),"b",form("both","member","p-b",false),await current(adminb,"b","both"));
 await assertFails(getDocs(collection(both,"orgs","b","dogadaji")));
 await assertSucceeds(getDocs(collection(both,"orgs","a","clanovi")));
 await save(superDb,actor(SUPER,true),"a",form("both","admin","p-a",false),await current(superDb,"a","both"));
 await assertFails(getDocs(collection(both,"orgs","a","clanovi")));
 assert.deepEqual(await readMemberships(both,email("both")),[]);
 // Creating an index alone, mismatched paired grant, forged role and modifying other DVD are rejected.
 await assertFails(setDoc(index(adminc,"c","both"),{email:email("both"),fullName:"both",role:"admin",active:true,orgId:"c",updatedAt:serverTimestamp()}));
 await assertFails(setDoc(index(adminb,"a","both"),{email:email("both"),fullName:"both",role:"admin",active:true,orgId:"a",updatedAt:serverTimestamp()}));
 await save(adminc,actor("adminc"),"c",form("both","admin","p-c"));
 await assertSucceeds(getDocs(collection(both,"orgs","c","clanovi")));
 await assertFails(getDocs(collection(both,"orgs","a","clanovi")));
 // Rename grant in B while keeping C and legacy A for the old login.
 await save(superDb,actor(SUPER,true),"b",form("renamed","admin","p-b"),await current(superDb,"b","both"));
 assert.equal((await getDoc(index(superDb,"b","both"))).exists(),false);
 assert.equal((await getDoc(index(superDb,"c","both"))).exists(),true);
 assert.equal((await getDoc(root(superDb,"both"))).data().orgId,"a");
 await assertSucceeds(getDocs(collection(user("renamed"),"orgs","b","clanovi")));
 await assertFails(getDocs(collection(user("renamed"),"orgs","c","clanovi")));
 console.log("PROLAZ: dva administratorstva, izolacija dozvola, primarni DVD, opoziv i migracija starih računa.");
}finally{await env.cleanup();}
