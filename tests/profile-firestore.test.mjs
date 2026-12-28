// Run only against the isolated demo emulator.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {collection,doc,getDoc,getDocs,setDoc,updateDoc,query,where,serverTimestamp,writeBatch,deleteDoc} from "firebase/firestore";
import {saveProfileContact,saveProfilePhoto} from "../src/services/profile.js";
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
  for(const [email,org] of [["admin@example.test","a"],["other@example.test","b"]]){
   const base={email,active:true,role:"admin",fullName:"Admin"};
   await setDoc(doc(db,"userIndex",email),{...base,orgId:org});
   await setDoc(ref(db,org,"members",email),{...base,permissions:{}});
  }
 });
 const db=client("x@example.test");
 await assertSucceeds(getDoc(ref(db,"a","clanovi","x")));
 await assertFails(getDoc(ref(db,"a","clanovi","y")));
 await assertFails(getDoc(ref(db,"b","clanovi","x")));
 await assertFails(getDocs(collection(db,"orgs","a","clanovi")));
 const admin=client("admin@example.test"),other=client("other@example.test");
 const session={active:true,orgId:"a",clanId:"x",user:{uid:"x@example.test",email:"x@example.test"}};
 await assertFails(updateDoc(ref(db,"a","clanovi","x"),{telefon:"+385 91 1234567",updatedAt:serverTimestamp()}));
 const old=(await getDoc(ref(db,"a","clanovi","x"))).data();
 await assertSucceeds(saveProfileContact(db,session,old,{telefon:"+385 91 1234567",email:"new@example.test",adresa:"Ulica 1"}));
 const changed=(await getDoc(ref(db,"a","clanovi","x"))).data();
 assert.equal(changed.adresa,"Ulica 1");
 assert.equal(changed.email,"new@example.test");
 await assert.rejects(saveProfileContact(db,session,old,{telefon:"091",email:"another@example.test",adresa:"Ulica 2"}),/promijenili/);
 const logs=collection(admin,"orgs","a","profileChanges");
 const first=await assertSucceeds(getDocs(logs));assert.equal(first.size,1);
 assert.deepEqual(new Set(first.docs[0].data().fields),new Set(["telefon","email","adresa"]));
 await assertFails(getDocs(collection(db,"orgs","a","profileChanges")));
 await assertFails(getDocs(collection(other,"orgs","a","profileChanges")));
 await assertFails(deleteDoc(first.docs[0].ref));
 await assertFails(setDoc(ref(db,"a","profileChanges","forged"),{actorUid:"x@example.test",actorEmail:"x@example.test",clanId:"x",fields:["email"],at:serverTimestamp()}));
 const avatar=ref(db,"a","profileAvatars","x@example.test");
 const photo="data:image/jpeg;base64,AAAA";
 await assertSucceeds(saveProfilePhoto(db,session,photo,""));
 assert.equal((await assertSucceeds(getDoc(avatar))).data().photo,photo);
 await assertFails(getDoc(ref(admin,"a","profileAvatars","x@example.test")));
 await assertFails(getDoc(ref(db,"b","profileAvatars","x@example.test")));
 await assertFails(setDoc(avatar,{photo:"data:image/jpeg;base64,BBBB",profileChangeId:"forged",updatedAt:serverTimestamp()}));
 await assertSucceeds(saveProfilePhoto(db,session,"",photo));
 const all=await assertSucceeds(getDocs(logs));assert.equal(all.size,3);
 const batch=writeBatch(db),forged=ref(db,"a","profileChanges","forged2");
 batch.update(ref(db,"a","clanovi","x"),{uloga:"Zapovjednik",email:"bad@example.test",profileChangeId:"forged2",updatedAt:serverTimestamp()});
 batch.set(forged,{actorUid:"x@example.test",actorEmail:"x@example.test",clanId:"x",fields:["email"],at:serverTimestamp()});
 await assertFails(batch.commit());
 const superUid="GoblP2Am8OgSyZ0ef8AlksH2ed02",superDb=env.authenticatedContext(superUid,{email:"super@example.test",email_verified:true}).firestore();
 // The former SuperAdmin UID may now use only its explicitly granted DVD permissions.
 const formerSuperDb=env.authenticatedContext("fiQ0Iy6XszdCrRa2xCNYsWo9IfX2",{email:"admin@example.test",email_verified:true}).firestore();
 await assertSucceeds(getDocs(collection(superDb,"orgs")));
 await assertFails(getDocs(collection(formerSuperDb,"orgs")));
 await assertSucceeds(getDoc(ref(formerSuperDb,"a","clanovi","x")));
 await assertFails(getDoc(ref(formerSuperDb,"b","clanovi","x")));
 await assertFails(getDoc(doc(formerSuperDb,"superProfile","fiQ0Iy6XszdCrRa2xCNYsWo9IfX2")));
 const superSession={active:true,isSuperAdmin:true,user:{uid:superUid,email:"super@example.test"}};
 await assertSucceeds(saveProfilePhoto(superDb,superSession,photo,""));
 await assertFails(getDoc(doc(db,"superProfile",superUid)));
 await assertSucceeds(saveProfileContact(superDb,superSession,{}, {telefon:"091",email:"super@example.test",adresa:"Ulica"}));
 assert.equal((await getDoc(doc(superDb,"superProfile",superUid))).data().photo,photo);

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
