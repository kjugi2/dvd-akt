import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {collection,doc,getDocFromServer,getDocsFromServer,setDoc,serverTimestamp,writeBatch} from "firebase/firestore";
import {createBookService} from "../src/services/evidencijeCore.js";
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules:readFileSync("firestore.rules","utf8")}});
const org="directory-test",email=id=>id+"@example.test",rec=(db,name,id)=>doc(db,"orgs",org,name,id),col=(db,name)=>collection(db,"orgs",org,name);
const auth=id=>env.authenticatedContext(id,{email:email(id),email_verified:true}).firestore();
const entry={naziv:"Tjedni pregled",datumYMD:"2026-12-23",clanId:"operator",stanje:"Ispravno"};
const rows=async(db,name)=>(await getDocsFromServer(col(db,name))).docs.map(d=>({...d.data(),id:d.id}));
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();await setDoc(doc(db,"orgs",org),{name:"Test",status:"active"});
  for(const [id,role,permissions] of [["admin","admin",{}],["operator","member",{popisOpreme:1,inventar:1,kontrolnaKnjiga:2,zaduzenja:1,clanovi:1,vozila:1}],["viewer","member",{popisOpreme:1,inventar:1}]]){
   const common={email:email(id),fullName:id,role,active:true};
   await setDoc(doc(db,"userIndex",email(id)),{...common,orgId:org});await setDoc(rec(db,"members",email(id)),{...common,permissions,clanId:id});
   await setDoc(rec(db,"clanovi",id),{ime:id,prezime:"Test"});
  }
  await setDoc(rec(db,"inventar","AG001"),{inv:"AG001",naziv:"Agregat",kategorija:"Agregati",status:"Na skladištu",stanje:"Ispravno",kolicina:1,jedinica:"kom",lokacija:"Skladište",createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
  await setDoc(rec(db,"skladiste","manual"),{inv:"RU001",naziv:"Pila",ukupno:1,jedinica:"kom",createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
 });
 const admin=auth("admin"),operator=auth("operator"),viewer=auth("viewer"),service=createBookService(operator);
 const target={module:"inventar",id:"AG001"};
 await Promise.all([service.saveControlEntry(org,"",entry,"","operator",target),service.saveControlEntry(org,"",{...entry,naziv:"Servis"},"","operator",target)]);
 let books=await rows(admin,"kontrolnaKnjiga");assert.equal(books.length,1);assert.equal(books[0].unosi.length,2);assert.equal(books[0].inv,"AG001");
 assert.equal((await getDocFromServer(rec(admin,"inventar","AG001"))).data().kolicina,1);
 console.log("OK: Istodobni novi zapisi s kartona opreme stvaraju samo jednu kontrolnu knjigu.");
 await service.saveControlEntry(org,"",entry,"","operator",{module:"skladiste",id:"manual"});
 books=await rows(admin,"kontrolnaKnjiga");assert.equal(books.length,2);assert.equal(books.find(b=>b.inv==="RU001").skladisteId,"manual");
 await assertFails(createBookService(viewer).saveControlEntry(org,"",entry,"","viewer",target));
 await assertFails(getDocsFromServer(col(viewer,"kontrolnaKnjiga")));
 await assertSucceeds(getDocFromServer(rec(viewer,"inventar","AG001")));
 const batch=writeBatch(admin);batch.update(doc(admin,"userIndex",email("viewer")),{updatedAt:serverTimestamp()});batch.update(rec(admin,"members",email("viewer")),{permissions:{popisOpreme:1,inventar:1},updatedAt:serverTimestamp()});await assertSucceeds(batch.commit());
 console.log("OK: Ručna zaliha se povezuje, pregled ne daje pravo rada ili uvida u druge module; admin sprema novu dozvolu.");
 console.log("PROLAZ: provjere centralnog popisa opreme.");
}finally{await env.cleanup();}
