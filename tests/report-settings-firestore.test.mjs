import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {doc,setDoc,getDocFromServer,getDocsFromServer,collection,serverTimestamp,updateDoc,deleteDoc} from "firebase/firestore";
import {loadReportSettings,saveReportSettings,reportSettingsRef} from "../src/services/reportSettings.js";
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error("Pokreni u Firestore Emulatoru.");
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules:readFileSync("firestore.rules","utf8")}});
const email=id=>id+"@example.test",org="report-dvd",auth=id=>env.authenticatedContext(id,{email:email(id),email_verified:true}).firestore();
const logo={id:"logo-id",name:"logo.jpg",width:32,height:32,dataUrl:"data:image/jpeg;base64,AAAA"};
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();
  for(const id of [org,"other-dvd"])await setDoc(doc(db,"orgs",id),{name:id,status:"active"});
  for(const [id,role,permissions,oid] of [["admin","admin",{},org],["admin2","admin",{},org],["reader","member",{dogadaji:1},org],["editor","member",{dogadaji:3},org],["none","member",{},org],["other","admin",{},"other-dvd"]]){
   const common={email:email(id),fullName:id,role,active:true};
   await setDoc(doc(db,"userIndex",email(id)),{...common,orgId:oid});
   await setDoc(doc(db,"orgs",oid,"members",email(id)),{...common,permissions});
  }
 });
 const admin=auth("admin"),admin2=auth("admin2"),reader=auth("reader"),editor=auth("editor"),other=auth("other"),none=auth("none");
 assert.deepEqual(await loadReportSettings(admin,org),{logo:null,updatedAt:null});
 await saveReportSettings(admin,org,"admin",logo,null);
 const saved=await loadReportSettings(reader,org);assert.deepEqual(saved.logo,logo);
 await assertFails(loadReportSettings(none,org));await assertFails(loadReportSettings(other,org));
 await assertFails(saveReportSettings(editor,org,"editor",null,saved.updatedAt));
 await assertFails(saveReportSettings(other,org,"other",null,saved.updatedAt));
 await assertFails(updateDoc(reportSettingsRef(admin,org),{updatedBy:"admin2",updatedAt:serverTimestamp(),logo:null}));
 await assertFails(updateDoc(reportSettingsRef(admin,org),{updatedBy:"admin",updatedAt:serverTimestamp(),logo:{...logo,dataUrl:"data:text/html;base64,AAAA"}}));
 await assertFails(updateDoc(reportSettingsRef(admin,org),{updatedBy:"admin",updatedAt:serverTimestamp(),logo:{...logo,width:1281}}));
 await assertFails(setDoc(doc(admin,"orgs",org,"postavkeIzvjestaja","arbitrary"),{updatedBy:"admin",updatedAt:serverTimestamp(),logo:null}));
 await assertFails(deleteDoc(reportSettingsRef(admin,org)));
 await assertSucceeds(getDocsFromServer(collection(admin,"orgs",org,"postavkeIzvjestaja")));
 await assertFails(getDocsFromServer(collection(reader,"orgs",org,"postavkeIzvjestaja")));
 await saveReportSettings(admin,org,"admin",null,saved.updatedAt);
 await assert.rejects(saveReportSettings(admin2,org,"admin2",logo,saved.updatedAt),/izmijenjene/);
 assert.equal((await loadReportSettings(reader,org)).logo,null);
 console.log("PROLAZ: logotip po društvu, administracija, pregled događaja, neispravne slike, uklanjanje i zaštita od prepisivanja.");
}finally{await env.cleanup();}
