// Isolated emulator only, never production.
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {collection,doc,getDoc,getDocs,setDoc,updateDoc,deleteDoc,serverTimestamp} from "firebase/firestore";
import {saveAnnouncement,saveOrgSettings,markNoticesRead} from "../src/services/communication.js";
import {SETTINGS_EMPTY} from "../src/pages/communicationUtils.js";
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules:readFileSync("firestore.rules","utf8")}});
const client=id=>env.authenticatedContext(id,{email:id+"@example.test",email_verified:true}).firestore();
const ref=(db,org,col,id)=>doc(db,"orgs",org,col,id);
const sess=(id,orgId="a")=>({orgId,user:{uid:id}});
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();
  for(const [org,status] of [["a","active"],["b","active"],["c","inactive"]])await setDoc(doc(db,"orgs",org),{status,name:org});
  for(const [id,org,role,permissions,active] of [["admin","a","admin",{},true],["reader","a","member",{oglasnaPloca:1,postavkeDrustva:1},true],["editor","a","member",{oglasnaPloca:2,postavkeDrustva:2},true],["manager","a","member",{oglasnaPloca:3},true],["none","a","member",{},true],["other","b","admin",{},true],["disabled","a","member",{oglasnaPloca:3},false],["inactive","c","admin",{},true]]){
   const email=id+"@example.test",base={email,role,active,fullName:id};
   await setDoc(doc(db,"userIndex",email),{...base,orgId:org});
   await setDoc(ref(db,org,"members",email),{...base,permissions});
  }
 });
 const admin=client("admin"),reader=client("reader"),editor=client("editor"),manager=client("manager"),none=client("none"),other=client("other");
 const post={title:"Test",body:"Tekst",priority:"important",pinned:true,notify:true};
 await assertSucceeds(saveAnnouncement(editor,sess("editor"),post));
 const rows=await assertSucceeds(getDocs(collection(reader,"orgs","a","oglasnaPloca")));
 const original={...rows.docs[0].data(),id:rows.docs[0].id},id=original.id;
 await assertFails(getDoc(ref(none,"a","oglasnaPloca",id)));
 for(const denied of [other,client("disabled"),client("inactive")])await assertFails(getDocs(collection(denied,"orgs","a","oglasnaPloca")));
 await assertFails(saveAnnouncement(reader,sess("reader"),post));
 await assertFails(updateDoc(ref(editor,"a","oglasnaPloca",id),{createdBy:"fake",updatedAt:serverTimestamp(),updatedBy:"editor",revision:2}));
 await assertFails(updateDoc(ref(editor,"a","oglasnaPloca",id),{notify:false,updatedAt:serverTimestamp(),updatedBy:"editor",revision:2}));
 await assertFails(deleteDoc(ref(editor,"a","oglasnaPloca",id)));
 await assertSucceeds(saveAnnouncement(editor,sess("editor"),{...post,archived:true},original));
 await assertSucceeds(deleteDoc(ref(manager,"a","oglasnaPloca",id)));
 await assertSucceeds(saveOrgSettings(admin,sess("admin"),{...SETTINGS_EMPTY,officialName:"DVD Test"},null));
 const settings=(await assertSucceeds(getDoc(ref(reader,"a","postavkeDrustva","main")))).data();
 await assertFails(saveOrgSettings(reader,sess("reader"),{...settings,pushEnabled:false},settings));
 await assertSucceeds(saveOrgSettings(editor,sess("editor"),{...settings,pushEnabled:false},settings));
 await assertFails(updateDoc(ref(editor,"a","postavkeDrustva","main"),{role:"admin",updatedAt:serverTimestamp(),updatedBy:"editor"}));
 await assertFails(updateDoc(doc(editor,"orgs","a"),{status:"inactive"}));
 await assertFails(getDoc(ref(other,"a","postavkeDrustva","main")));
 await assertFails(getDoc(ref(none,"a","postavkeDrustva","main")));
 const receipt=(db,uid,org="a")=>doc(db,"orgs",org,"noticeState",uid,"read","board:test:1");
 await assertSucceeds(markNoticesRead(none,sess("none"),["board:test:1"]));
 await assertSucceeds(getDoc(receipt(none,"none")));
 await assertFails(getDoc(receipt(admin,"none")));
 await assertFails(getDoc(receipt(other,"none")));
 await assertFails(setDoc(receipt(reader,"none"),{at:serverTimestamp()}));
 await assertFails(setDoc(receipt(none,"none","b"),{at:serverTimestamp()}));
 await assertFails(setDoc(receipt(none,"none"),{at:serverTimestamp(),body:"forged"}));
 console.log("PROLAZ: objave, postavke, dozvole, privatne potvrde čitanja i odvajanje društava.");
}finally{await env.cleanup();}
