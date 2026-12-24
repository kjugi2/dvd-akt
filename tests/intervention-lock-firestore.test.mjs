import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {doc,setDoc,getDocFromServer,updateDoc,deleteDoc,deleteField,serverTimestamp,writeBatch} from "firebase/firestore";
import {createEventWithPhotosInDb,saveEventDetailsInDb,saveEventAttendanceInDb} from "../src/services/attendanceCore.js";
import {setInterventionLockInDb} from "../src/services/interventionLock.js";
import {attendanceDrafts} from "../src/pages/attendanceUtils.js";
import {photoRef} from "../src/services/interventionPhotos.js";
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error("Samo emulator.");
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules:readFileSync("firestore.rules","utf8")}});
const email=id=>id+"@example.test",auth=id=>env.authenticatedContext(id,{email:email(id),email_verified:true}).firestore();
const photo={id:"p",name:"test.jpg",width:100,height:100,dataUrl:"data:image/jpeg;base64,AAAA"};
const eventFields={naziv:"Test intervencija",vrstaDogadaja:"intervention",vrstaDogadajaVersion:2,clanovi:["writer"],clanSudjelovanje:[],pocetak:"2026-12-24T11:00:00Z",kraj:"2026-12-24T12:00:00Z"};
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async ctx=>{
  const db=ctx.firestore();
  for(const org of ["a","b"])await setDoc(doc(db,"orgs",org),{status:"active"});
  for(const [id,org,role,permissions,duty] of [
    ["admin","a","admin",{},[]],["writer","a","member",{dogadaji:3,clanovi:3,lijecnicki:2},[]],
    ["commander","a","member",{dogadaji:1},["Zapovjednik"]],["deputy","a","member",{dogadaji:3},["Zamjenik zapovjednika"]],
    ["reader","a","member",{dogadaji:1},[]],["other","b","admin",{},["Zapovjednik"]]
  ]){
    const data={email:email(id),role,active:true,fullName:id};
    await setDoc(doc(db,"userIndex",email(id)),{...data,orgId:org});
    await setDoc(doc(db,"orgs",org,"members",email(id)),{...data,permissions,clanId:id});
    await setDoc(doc(db,"orgs",org,"clanovi",id),{ime:id,prezime:"Test",uloga:"Operativni",duznosti:duty});
  }
 });
 const writer=auth("writer"),admin=auth("admin"),commander=auth("commander"),reader=auth("reader"),deputy=auth("deputy"),other=auth("other");
 const id=await createEventWithPhotosInDb(writer,"a",eventFields,[photo]);
 const ref=db=>doc(db,"orgs","a","dogadaji",id),read=async()=>({...((await getDocFromServer(ref(writer))).data()),id});
 const transition=(db,uid,locked)=>updateDoc(ref(db),{interventionLock:{locked,at:serverTimestamp(),by:uid},updatedAt:serverTimestamp()});
 await assertFails(setDoc(doc(writer,"orgs","a","dogadaji","forged"),{...eventFields,interventionLock:{locked:true,at:serverTimestamp(),by:"writer"}}));
 await assertFails(transition(reader,"reader",true));
 const normalRef=doc(writer,"orgs","a","dogadaji","normal");
 await assertSucceeds(setDoc(normalRef,{naziv:"Radna akcija",vrstaDogadaja:"activity"}));
 await assertFails(updateDoc(normalRef,{interventionLock:{locked:true,at:serverTimestamp(),by:"writer"},updatedAt:serverTimestamp()}));
 const legacyRef=doc(writer,"orgs","a","dogadaji","legacy");
 await assertSucceeds(setDoc(legacyRef,{naziv:"Stara intervencija",aktivnostKategorijaNaziv:"Intervencije"}));
 await assertSucceeds(updateDoc(legacyRef,{interventionLock:{locked:true,at:serverTimestamp(),by:"writer"},updatedAt:serverTimestamp()}));
 await assertFails(transition(writer,"commander",true));
 let saved=await read();
 await setInterventionLockInDb(writer,"a",saved,true,"writer");
 const locked=await read();assert.equal(locked.interventionLock.locked,true);assert.equal(locked.interventionLock.by,"writer");
 await assertSucceeds(getDocFromServer(ref(reader)));await assertSucceeds(getDocFromServer(photoRef(ref(reader))));
 for(const db of [writer,admin,commander,deputy]){
  await assertFails(updateDoc(ref(db),{naziv:"Nedopuštena izmjena"}));
  await assertFails(updateDoc(ref(db),{interventionLock:deleteField()}));
  await assertFails(deleteDoc(ref(db)));
  await assertFails(setDoc(photoRef(ref(db)),{images:[{...photo,id:"p2"}],updatedAt:serverTimestamp()}));
  await assertFails(deleteDoc(photoRef(ref(db))));
 }
 await assert.rejects(()=>saveEventDetailsInDb(writer,"a",saved,{naziv:"Zastarjelo"}),/zaključana/);
 await assert.rejects(()=>saveEventAttendanceInDb(writer,"a",saved,attendanceDrafts(saved)),/zaključana/);
 for(const [db,uid] of [[writer,"writer"],[deputy,"deputy"],[reader,"reader"],[other,"other"]])await assertFails(transition(db,uid,false));
 // No privilege escalation via ordinary member editing or swapping the linked ID.
 await assertFails(updateDoc(doc(writer,"orgs","a","clanovi","writer"),{duznosti:["Zapovjednik"]}));
 await assertFails(updateDoc(doc(writer,"orgs","a","clanovi","writer"),{uloga:"Zapovjednik"}));
 await assertFails(deleteDoc(doc(writer,"orgs","a","clanovi","commander")));
 await assertFails(updateDoc(doc(writer,"orgs","a","members",email("writer")),{clanId:"commander",updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(ref(admin),{naziv:"Izmjena u istom upisu",interventionLock:{locked:false,by:"admin",at:serverTimestamp()},updatedAt:serverTimestamp()}));
 const batch=writeBatch(admin);batch.update(ref(admin),{interventionLock:{locked:false,by:"admin",at:serverTimestamp()},updatedAt:serverTimestamp()});batch.set(photoRef(ref(admin)),{images:[{...photo,id:"p3"}],updatedAt:serverTimestamp()});await assertFails(batch.commit());
 const deleteBatch=writeBatch(admin);deleteBatch.delete(photoRef(ref(admin)));deleteBatch.delete(ref(admin));await assertFails(deleteBatch.commit());
 await setInterventionLockInDb(commander,"a",locked,false,"commander");
 saved=await read();assert.equal(saved.interventionLock.locked,false);assert.equal(saved.interventionLock.by,"commander");assert.equal(saved.naziv,eventFields.naziv);
 await assertSucceeds(saveEventDetailsInDb(writer,"a",saved,{naziv:"Dopuštena dopuna"}));
 await setInterventionLockInDb(writer,"a",await read(),true,"writer");
 await setInterventionLockInDb(admin,"a",await read(),false,"admin");
 await assertSucceeds(updateDoc(doc(admin,"orgs","a","clanovi","commander"),{duznosti:[]}));
 await setInterventionLockInDb(writer,"a",await read(),true,"writer");
 await assertFails(transition(commander,"commander",false));
 console.log("PROLAZ: zaključavanje, zaštita podataka i fotografija, otključavanje samo zapovjednik/admin, zaštita od samododjele ovlasti.");
}finally{await env.cleanup();}
