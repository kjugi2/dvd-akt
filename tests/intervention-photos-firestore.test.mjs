import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails} from "@firebase/rules-unit-testing";
import {doc,setDoc,getDocFromServer,updateDoc,deleteDoc,serverTimestamp} from "firebase/firestore";
import {createEventWithPhotosInDb,saveEventDetailsInDb} from "../src/services/attendanceCore.js";
import {loadEventPhotos,photoRef} from "../src/services/interventionPhotos.js";
import {createBookService} from "../src/services/evidencijeCore.js";
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error("Samo emulator.");
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules:readFileSync("firestore.rules","utf8")}});
const email=id=>id+"@example.test",auth=id=>env.authenticatedContext(id,{email:email(id),email_verified:true}).firestore();
const photo={id:"p",name:"test.jpg",width:1280,height:800,dataUrl:"data:image/jpeg;base64,"+"A".repeat(170000)};
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();
  for(const org of ["a","b"])await setDoc(doc(db,"orgs",org),{status:"active"});
  for(const [id,org,role,permissions] of [["admin","a","admin",{}],["editor","a","member",{dogadaji:2}],["reader","a","member",{dogadaji:1}],["other","b","admin",{}]]){
    const data={email:email(id),role,active:true,fullName:id};
    await setDoc(doc(db,"userIndex",email(id)),{...data,orgId:org});
    await setDoc(doc(db,"orgs",org,"members",email(id)),{...data,permissions});
  }
 });
 const admin=auth("admin"),editor=auth("editor"),reader=auth("reader"),other=auth("other");
 const id=await createEventWithPhotosInDb(editor,"a",{naziv:"Intervencija",vrstaDogadaja:"intervention"},[photo]);
 const ref=db=>doc(db,"orgs","a","dogadaji",id),read=async()=>({...((await getDocFromServer(ref(editor))).data()),id});
 let saved=await read();
 assert.equal(saved.intervencijaFotoCount,1);assert.equal((await loadEventPhotos(reader,"a",saved))[0].id,"p");
 await assertFails(getDocFromServer(photoRef(ref(other))));
 await assertFails(setDoc(photoRef(ref(reader)),{images:[photo],updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(ref(editor),{intervencijaFotoCount:2}));
 await assertFails(deleteDoc(photoRef(ref(editor))));
 await assertFails(deleteDoc(ref(admin)));
 await saveEventDetailsInDb(editor,"a",saved,{opis:"Dopuna"},[{...photo,id:"p2"}]);
 await assert.rejects(()=>saveEventDetailsInDb(editor,"a",saved,{opis:"Zastarjelo"},[]),/u međuvremenu/);
 saved=await read();assert.equal((await loadEventPhotos(editor,"a",saved))[0].id,"p2");
 await saveEventDetailsInDb(editor,"a",saved,{opis:"Uklonjeno"},[]);
 saved=await read();assert.equal(saved.intervencijaFotoCount,0);
 assert.equal((await getDocFromServer(photoRef(ref(editor)))).exists(),false);
 await saveEventDetailsInDb(editor,"a",saved,{},[photo]);
 await createBookService(admin).removeOperationalEvent("a",id);
 assert.equal((await getDocFromServer(ref(admin))).exists(),false);
 await env.withSecurityRulesDisabled(async context=>assert.equal((await getDocFromServer(photoRef(ref(context.firestore())))).exists(),false));
 console.log("PROLAZ: fotografije, atomski upis/brisanje, odvojena prava, zaštita od zastarjele izmjene.");
}finally{await env.cleanup();}
