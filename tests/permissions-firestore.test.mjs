// Samo demo Firestore Emulator. Ne koristiti produkcijsku bazu.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {collection,doc,getDoc,getDocs,setDoc,updateDoc,deleteDoc,writeBatch,serverTimestamp} from "firebase/firestore";
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules:readFileSync("firestore.rules","utf8")}});
// Production stores both membership and index under normalized email document IDs.
const email=id=>id.toLowerCase()+"@example.test";
const account=(db,id)=>doc(db,"userIndex",email(id));
const membership=(db,org,id)=>doc(db,"orgs",org,"members",email(id));
const rec=(db,org,module,id)=>doc(db,"orgs",org,module,id);
// Leave token casing untouched to test the rules’ emailId() normalization.
const auth=id=>env.authenticatedContext(id,{email:id+"@example.test",email_verified:true}).firestore();
let count=0;
const ok=async(label,action)=>{await assertSucceeds(action);console.log("OK:",label);count++;};
const no=async(label,action)=>{await assertFails(action);console.log("OK (odbijeno):",label);count++;};
function saveAccount(db,org,id,permissions,role="member",active=true,create=false,clanId=id){
 const batch=writeBatch(db),common={email:email(id),fullName:id,role,active};
 if(create){
  batch.set(account(db,id),{...common,orgId:org,updatedAt:serverTimestamp()});
  batch.set(membership(db,org,id),{...common,permissions,...(clanId?{clanId}:{}),createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
 }else{
  batch.update(account(db,id),{...common,updatedAt:serverTimestamp()});
  batch.update(membership(db,org,id),{...common,permissions,updatedAt:serverTimestamp()});
 }
 return batch.commit();
}
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();
  for(const org of ["a","b"])await setDoc(doc(db,"orgs",org),{status:"active"});
  for(const [id,org,role,permissions] of [["admin","a","admin",{}],["otherAdmin","b","admin",{}],["legacy","a","member",{}],["viewer","a","member",{dogadaji:1}],["secretary","a","member",{clanovi:1,lijecnicki:2}],["memberEditor","a","member",{clanovi:2}],["operator","a","member",{dogadaji:2}],["deleter","a","member",{dogadaji:3}]]){
   const common={email:email(id),fullName:id,role,active:true};
   await setDoc(account(db,id),{...common,orgId:org});
   await setDoc(membership(db,org,id),{...common,...(id==="legacy"?{}:{permissions})});
  }
  for(const id of ["new","delegate","bad","partial","otherAdmin"])await setDoc(rec(db,"a","clanovi",id),{ime:id});
  await setDoc(rec(db,"b","clanovi","otherOnly"),{ime:"Drugo društvo"});
  await setDoc(rec(db,"a","posudbe","test"),{naziv:"Pila"});
  await setDoc(rec(db,"a","dogadaji","event"),{naziv:"Test"});
  await setDoc(rec(db,"a","clanovi","person"),{ime:"Test",lijecnicki:"2028-01-01",lijecnickiDatum:"2026-01-01"});
  await setDoc(rec(db,"a","atesti","test"),{naziv:"Atest"});
  await setDoc(rec(db,"a","inventar","A001"),{naziv:"Test"});
 });
 const admin=auth("admin"),viewer=auth("viewer"),secretary=auth("secretary"),legacy=auth("legacy"),operator=auth("operator"),other=auth("otherAdmin"),editor=auth("memberEditor");
 await ok("Admin čita sve module",getDoc(rec(admin,"a","atesti","test")));
 await ok("Admin čita posudbe",getDocs(collection(admin,"orgs","a","posudbe")));
 await ok("Admin s miješanim velikim i malim slovima čita svoje društvo",getDoc(doc(other,"orgs","b")));
 await ok("Urednik s miješanim velikim i malim slovima čita svoje članstvo",getDoc(membership(editor,"a","memberEditor")));
 await ok("Član čita vlastite dozvole",getDoc(membership(viewer,"a","viewer")));
 await no("Član ne čita dozvole drugih",getDoc(membership(viewer,"a","admin")));
 await no("Član bez dozvola ne čita evidenciju",getDoc(rec(legacy,"a","dogadaji","event")));
 await ok("Pregled događaja dopušten",getDocs(collection(viewer,"orgs","a","dogadaji")));
 await no("Pregled ne dopušta uređivanje",updateDoc(rec(viewer,"a","dogadaji","event"),{naziv:"Promjena"}));
 await no("Pregled događaja ne otvara osobne podatke",getDocs(collection(viewer,"orgs","a","clanovi")));
 await no("Pregled događaja ne otvara inventar",getDoc(rec(viewer,"a","inventar","A001")));
 await ok("Tajnik uređuje samo datume liječničkih",updateDoc(rec(secretary,"a","clanovi","person"),{lijecnicki:"2028-02-01",lijecnickiDatum:"2026-02-01",updatedAt:serverTimestamp()}));
 await no("Tajnik ne mijenja ime",updateDoc(rec(secretary,"a","clanovi","person"),{ime:"Promjena"}));
 await no("Tajnik ne mijenja inventar",updateDoc(rec(secretary,"a","inventar","A001"),{naziv:"Promjena"}));
 await no("Uređivanje članova ne omogućuje promjenu liječničkog",updateDoc(rec(editor,"a","clanovi","person"),{lijecnicki:"2030-01-01"}));
 await ok("Uređivanje članova dopušta promjenu imena",updateDoc(rec(editor,"a","clanovi","person"),{ime:"Ispravak"}));
 await ok("Uređivanje članova dopušta unos bez liječničkog",setDoc(rec(editor,"a","clanovi","noMedical"),{ime:"Novi član"}));
 await no("Uređivanje članova ne dopušta unos datuma liječničkog bez ovlasti",setDoc(rec(editor,"a","clanovi","withMedical"),{ime:"Novi član",lijecnicki:"2028-01-01"}));
 await no("Uređivanje članova ne dopušta uklanjanje datuma liječničkog bez ovlasti",setDoc(rec(editor,"a","clanovi","person"),{ime:"Ispravak"}));
 await ok("Operativac dodaje događaj",setDoc(rec(operator,"a","dogadaji","new"),{naziv:"Novo"}));
 await no("Unos i uređivanje ne dopušta brisanje",deleteDoc(rec(operator,"a","dogadaji","new")));
 await ok("Puna prava modula dopuštaju brisanje",deleteDoc(rec(auth("deleter"),"a","dogadaji","new")));
 await no("Član ne dodjeljuje sam sebi prava",updateDoc(membership(viewer,"a","viewer"),{permissions:{inventar:3}}));
 await no("Admin ne mijenja vlastite ovlasti",saveAccount(admin,"a","admin",{},"member"));
 await no("Admin ne mijenja članstvo drugog DVD-a",saveAccount(admin,"b","otherAdmin",{},"admin"));
 await no("Admin ne preuzima postojeći drugi račun",saveAccount(admin,"a","otherAdmin",{},"admin",true,true));
 await no("Admin ne dodaje korisnika bez zrcalnog indeksa",setDoc(membership(admin,"a","partial"),{email:email("partial"),fullName:"partial",active:true,role:"member",permissions:{dogadaji:1},createdAt:serverTimestamp(),updatedAt:serverTimestamp()}));
 await no("Nevaljana vrijednost dozvole odbijena",saveAccount(admin,"a","bad",{dogadaji:4},"member",true,true));
 await no("Novi račun bez povezanog člana odbijen",saveAccount(admin,"a","unlinked",{},"member",true,true,""));
 await no("Račun se ne može povezati s članom iz drugog DVD-a",saveAccount(admin,"a","cross",{},"member",true,true,"otherOnly"));
 await ok("Admin poziva novog korisnika atomarno",saveAccount(admin,"a","new",{atesti:1},"member",true,true));
 const newcomer=auth("new");
 assert.equal((await getDoc(membership(admin,"a","new"))).data().clanId,"new");
 await no("Sam uvid u drugi modul nije uvid u posudbe",getDoc(rec(newcomer,"a","posudbe","test")));
 await ok("Novi korisnik vidi samo ateste",getDoc(rec(newcomer,"a","atesti","test")));
 await no("Novi korisnik ne čita događaje",getDoc(rec(newcomer,"a","dogadaji","event")));
 await ok("Admin dodjeljuje nova prava",saveAccount(admin,"a","new",{dogadaji:2},"member"));
 await no("Stara dozvola odmah prestaje",getDoc(rec(newcomer,"a","atesti","test")));
 await ok("Nova dozvola aktivna",updateDoc(rec(newcomer,"a","dogadaji","event"),{naziv:"Novi naziv"}));
 await ok("Admin može dodijeliti samo posudbe",saveAccount(admin,"a","new",{posudbe:2},"member"));
 await ok("Ovlašteni korisnik može uređivati posudbe",updateDoc(rec(newcomer,"a","posudbe","test"),{naziv:"Pila 2"}));
 await no("Pravo na posudbe ne omogućuje pisanje u knjigu zaduženja",setDoc(rec(newcomer,"a","zaduzenja","forbidden"),{naziv:"Test"}));
 await ok("Admin isključuje pristup bez brisanja korisnika",saveAccount(admin,"a","new",{dogadaji:2},"member",false));
 await no("Isključen korisnik ne čita podatke",getDoc(rec(newcomer,"a","dogadaji","event")));
 await ok("Admin promiče drugog korisnika u administratora",saveAccount(admin,"a","new",{},"admin",true));
 await ok("Novi admin može dodijeliti pristup",saveAccount(newcomer,"a","delegate",{atesti:1},"member",true,true));
 await no("Admin drugog društva ne pristupa korisnicima ovog DVD-a",getDocs(collection(other,"orgs","a","members")));
 assert.ok(count>=30);console.log("PROLAZ:",count,"provjera korisničkih dozvola.");
}finally{await env.cleanup();}
