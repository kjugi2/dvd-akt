import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails} from "@firebase/rules-unit-testing";
import {doc,setDoc,getDocFromServer,updateDoc,deleteDoc,serverTimestamp} from "firebase/firestore";
import {photoRef} from "../src/services/interventionPhotos.js";
import {saveVehicleInDb,loadVehiclePhoto,deleteVehicleInDb} from "../src/services/vehiclePhotos.js";
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error("Samo emulator.");
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules:readFileSync("firestore.rules","utf8")}});
const email=id=>id+"@example.test",auth=id=>env.authenticatedContext(id,{email:email(id),email_verified:true}).firestore();
const photo={id:"vehicle-photo",name:"MAN.jpg",width:1280,height:800,dataUrl:"data:image/jpeg;base64,"+"A".repeat(170000)};
const form={model:"MAN",registracija:"KR 100 AA",status:"Operativno",tip:"Navalno vozilo",kilometraza:"100"};
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();
  for(const org of ["a","b"])await setDoc(doc(db,"orgs",org),{status:"active"});
  for(const [id,org,role,permissions] of [["admin","a","admin",{}],["editor","a","member",{vozila:2}],["reader","a","member",{vozila:1}],["other","b","admin",{}]]){
    const data={email:email(id),role,active:true,fullName:id};
    await setDoc(doc(db,"userIndex",email(id)),{...data,orgId:org});
    await setDoc(doc(db,"orgs",org,"members",email(id)),{...data,permissions});
  }
 });
 const admin=auth("admin"),editor=auth("editor"),reader=auth("reader"),other=auth("other");
 const id=await saveVehicleInDb(editor,"a",null,form,photo);
 const ref=db=>doc(db,"orgs","a","vozila",id),read=async()=>({...((await getDocFromServer(ref(editor))).data()),id});
 const first=await read();
 assert.equal(first.voziloFotoId,photo.id);assert.equal((await loadVehiclePhoto(reader,"a",first)).name,"MAN.jpg");
 assert.equal(first.dataUrl,undefined);
 await assertFails(getDocFromServer(photoRef(ref(other))));
 await assertFails(setDoc(photoRef(ref(reader)),{images:[photo],updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(ref(editor),{voziloFotoId:"missing"}));
 await assertFails(deleteDoc(photoRef(ref(editor))));
 await assertFails(deleteDoc(ref(admin)));
 await assertFails(setDoc(photoRef(ref(editor)),{images:[photo],updatedAt:serverTimestamp()})); // parent update required
 await saveVehicleInDb(editor,"a",first,{...form,model:"MAN TGM"},undefined);
 let current=await read();assert.equal(current.voziloFotoId,photo.id);assert.equal(current.model,"MAN TGM");
 await assert.rejects(()=>saveVehicleInDb(editor,"a",first,form,null),/u međuvremenu/);
 await saveVehicleInDb(editor,"a",current,form,{...photo,id:"replacement"});
 current=await read();assert.equal((await loadVehiclePhoto(editor,"a",current)).id,"replacement");
 await saveVehicleInDb(editor,"a",current,form,null);
 current=await read();assert.equal(current.voziloFotoId,"");assert.equal((await getDocFromServer(photoRef(ref(editor)))).exists(),false);
 await saveVehicleInDb(editor,"a",current,form,photo);
 await assertFails(deleteVehicleInDb(editor,"a",id));
 await deleteVehicleInDb(admin,"a",id);
 assert.equal((await getDocFromServer(ref(admin))).exists(),false);
 await env.withSecurityRulesDisabled(async context=>assert.equal((await getDocFromServer(photoRef(ref(context.firestore())))).exists(),false));
 const noPhotoId=await saveVehicleInDb(editor,"a",null,form,undefined);
 assert.ok(noPhotoId);
 console.log("PROLAZ: fotografija vozila, zamjena, uklanjanje, atomsko brisanje, zastarjeli obrazac i dozvole društva.");
}finally{await env.cleanup();}
