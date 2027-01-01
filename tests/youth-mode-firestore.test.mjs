import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {doc,collection,getDoc,getDocs,setDoc,updateDoc,query,where,serverTimestamp} from "firebase/firestore";
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error("Pokreni samo u emulatoru.");
const SUPER="superadmin-test",email="admin@example.test";
const rules=readFileSync("firestore.rules","utf8").replace(/request\.auth\.uid == '[^']+'/, "request.auth.uid == '"+SUPER+"'");
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules}});
const ref=(db,org,module,id)=>doc(db,"orgs",org,module,id);
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  for(const org of ["standard","youth"]){
   await setDoc(doc(db,"orgs",org),{name:org,status:"active",orgType:org});
   const base={email,fullName:"Admin",role:"admin",active:true};
   await setDoc(doc(db,"userIndex",email,"orgMemberships",org),{...base,orgId:org});
   await setDoc(ref(db,org,"members",email),{...base,clanId:"child",permissions:{}});
   await setDoc(ref(db,org,"dogadaji","activity"),{vrstaDogadaja:"youth",naziv:"Vježba"});
   await setDoc(ref(db,org,"dogadaji","intervention"),{vrstaDogadaja:"intervention",naziv:"Intervencija"});
   await setDoc(ref(db,org,"kalendar","activity"),{group:"youth",kind:"activity"});
   await setDoc(ref(db,org,"kalendar","rental"),{group:"",kind:"rental"});
   await setDoc(ref(db,org,"vozila","v"),{naziv:"Vozilo"});
   await setDoc(ref(db,org,"zaduzenja","z"),{clanId:"child"});
   await setDoc(ref(db,org,"clanovi","child"),{ime:"Iva",prezime:"Test",uloga:"Podmladak"});
  }
 });
 const db=env.authenticatedContext("admin",{email,email_verified:true}).firestore();
 const superDb=env.authenticatedContext(SUPER,{email:"super@example.test",email_verified:true}).firestore();
 for(const actor of [db,superDb]){
  await assertSucceeds(getDoc(ref(actor,"standard","vozila","v")));
  await assertFails(getDoc(ref(actor,"youth","vozila","v")));
  await assertFails(setDoc(ref(actor,"youth","vozila","new"),{naziv:"Vozilo"}));
  await assertFails(getDoc(ref(actor,"youth","zaduzenja","z")));
  await assertFails(getDocs(collection(actor,"orgs","youth","dogadaji")));
  await assertSucceeds(getDocs(query(collection(actor,"orgs","youth","dogadaji"),where("vrstaDogadaja","==","youth"))));
  await assertFails(getDoc(ref(actor,"youth","dogadaji","intervention")));
  await assertFails(setDoc(ref(actor,"youth","dogadaji","new-intervention"),{vrstaDogadaja:"intervention"}));
  await assertFails(setDoc(ref(actor,"youth","dogadaji","bad-vehicle"),{vrstaDogadaja:"youth",vozila:["v"]}));
  await assertSucceeds(setDoc(ref(actor,"youth","dogadaji","new-"+(actor===db?"admin":"super")),{vrstaDogadaja:"youth",vozila:[],oprema:[]}));
  await assertFails(updateDoc(ref(actor,"youth","dogadaji","activity"),{vrstaDogadaja:"intervention"}));
  await assertFails(getDoc(ref(actor,"youth","kalendar","rental")));
  await assertSucceeds(getDocs(query(collection(actor,"orgs","youth","kalendar"),where("group","==","youth"))));
  await assertFails(setDoc(ref(actor,"youth","clanovi","bad"),{uloga:"Operativni"}));
  await assertSucceeds(setDoc(ref(actor,"youth","clanovi","mentor-"+(actor===db?"admin":"super")),{ime:"Iva",prezime:"Test",uloga:"Mentor"}));
  await assertSucceeds(updateDoc(ref(actor,"youth","clanovi","child"),{ime:"Iva - ispravak"+(actor===db?" admin":" super")}));
  await assertFails(updateDoc(ref(actor,"youth","clanovi","child"),{uloga:"Operativni"}));
  await assertFails(updateDoc(ref(actor,"youth","clanovi","child"),{duznosti:["Zapovjednik"]}));
  await assertFails(updateDoc(ref(actor,"youth","clanovi","child"),{lijecnicki:"2029-01-01"}));
 }
 console.log("PROLAZ: odvojeni načini rada, izolacija operativnih modula i ograničeni upiti.");
}finally{await env.cleanup();}
