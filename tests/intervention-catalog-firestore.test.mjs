// Isključivo demo Firestore emulator (bez pristupa produkciji).
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {doc,collection,query,orderBy,getDocFromServer,getDocsFromServer,setDoc,updateDoc,deleteDoc,serverTimestamp} from "firebase/firestore";
import {INTERVENTION_CATALOG_ID,defaultInterventionNodes,interventionCatalogState,interventionSelection} from "../src/pages/interventionCatalog.js";
import {changeInterventionCatalog} from "../src/services/interventionCatalog.js";
import {vehicleForm,vehiclePayload} from "../src/pages/vozilaUtils.js";
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error("Test pokreni samo kroz Firebase Emulator.");
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules:readFileSync("firestore.rules","utf8")}});
const email=id=>id.toLowerCase()+"@example.test";
const auth=id=>env.authenticatedContext(id,{email:email(id),email_verified:true}).firestore();
const ref=(db,org,module,id)=>doc(db,"orgs",org,module,id);
const cat=(db,org="a")=>ref(db,org,"aktivnostiKategorije",INTERVENTION_CATALOG_ID);
const read=async(db,org="a")=>{const snap=await getDocFromServer(cat(db,org));return interventionCatalogState(snap.exists()?snap.data():null);};
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();
  for(const org of ["a","b"])await setDoc(doc(db,"orgs",org),{status:"active"});
  for(const [id,org,role,permissions] of [["admin","a","admin",{}],["editor","a","member",{aktivnosti:2}],["reader","a","member",{aktivnosti:1}],["eventWriter","a","member",{dogadaji:2,aktivnosti:1}],["other","b","admin",{}],["denied","a","member",{}]]){
   const data={email:email(id),role,active:true,fullName:id};
   await setDoc(doc(db,"userIndex",email(id)),{...data,orgId:org});
   await setDoc(ref(db,org,"members",email(id)),{...data,permissions});
  }
  await setDoc(ref(db,"a","aktivnostiKategorije","old"),{naziv:"Vježbe",vrstaDogadaja:"activity"});
  await setDoc(ref(db,"a","vozila","v"),{tip:"Navalno vozilo",model:"MAN",registracija:"KR 100 AA",status:"Operativno",operativniIzlasci:[{id:"old-trip",kmOd:100,kmDo:120}]});
 });
 const admin=auth("admin"),editor=auth("editor"),reader=auth("reader"),eventWriter=auth("eventWriter"),other=auth("other");
 const initial=await read(reader);
 assert.equal(initial.version,0);assert.equal(Object.keys(initial.nodes).length,67);
 await assertFails(getDocFromServer(cat(auth("denied"))));
 await assertFails(getDocFromServer(cat(other)));
 await assertFails(setDoc(cat(reader),{nodes:defaultInterventionNodes(),version:1,updatedAt:serverTimestamp()}));
 await assertFails(setDoc(cat(editor),{nodes:{},version:1,updatedAt:serverTimestamp()}));
 await assertSucceeds(changeInterventionCatalog(editor,"a",0,{kind:"add",parentId:"int_pozar",id:"int_new",naziv:"Test vrsta"}));
 let current=await read(reader);
 assert.equal(current.version,1);assert.equal(current.nodes.int_new.naziv,"Test vrsta");
 const oldQuery=await getDocsFromServer(query(collection(admin,"orgs","a","aktivnostiKategorije"),orderBy("naziv")));
 assert.deepEqual(oldQuery.docs.map(d=>d.id),["old"]);
 await assertSucceeds(changeInterventionCatalog(editor,"a",1,{kind:"rename",id:"int_new",naziv:"Novi naziv"}));
 await assertFails(changeInterventionCatalog(editor,"a",2,{kind:"delete",id:"int_pozar_stambeni"}));
 await assertFails(changeInterventionCatalog(reader,"a",2,{kind:"rename",id:"int_new",naziv:"Neovlašteno"}));
 await assert.rejects(changeInterventionCatalog(admin,"a",1,{kind:"rename",id:"int_new",naziv:"Zastarjelo"}),/u međuvremenu/);
 console.log("OK: Zadane stavke, odvojena prava pregleda/uređivanja/brisanja, stari katalog i zaštita od zastarjele verzije.");
 const ids=["int_pozar","int_pozar_stambeni","int_pozar_stambeni_kuca"];
 const [catName,typeName,subName]=interventionSelection((await read(eventWriter)).nodes,ids);
 const event={naziv:"Požar test",vrstaDogadaja:"intervention",aktivnostKategorijaId:ids[0],aktivnostKategorijaNaziv:catName,aktivnostId:ids[1],aktivnostNaziv:typeName,intervencijaPodvrstaId:ids[2],intervencijaPodvrstaNaziv:subName,pocetak:"2026-12-20T08:00:00Z"};
 await assertSucceeds(setDoc(ref(eventWriter,"a","dogadaji","event"),event));
 await assertSucceeds(changeInterventionCatalog(admin,"a",2,{kind:"delete",id:ids[1]}));
 current=await read(admin);assert.equal(current.nodes[ids[2]],undefined);
 assert.equal((await getDocFromServer(ref(admin,"a","dogadaji","event"))).data().intervencijaPodvrstaNaziv,"Obiteljska kuća");
 assert.equal((await read(other,"b")).version,0);
 await assertFails(deleteDoc(cat(admin)));
 const carRef=ref(admin,"a","vozila","v"),car=(await getDocFromServer(carRef)).data();
 const payload=vehiclePayload({...vehicleForm(car),kolicinaVode:"2000",kolicinaPjenila:"Nema",vrstaPumpe:"16/8"},car);
 await assertSucceeds(updateDoc(carRef,{...payload,updatedAt:serverTimestamp()}));
 const saved=(await getDocFromServer(carRef)).data();
 assert.deepEqual([saved.kolicinaVode,saved.kolicinaPjenila,saved.vrstaPumpe],["2000","Nema","16/8"]);
 assert.deepEqual(saved.operativniIzlasci,car.operativniIzlasci);
 console.log("PROLAZ: katalog je odvojen po DVD-u, povijesni događaj i izlasci vozila su sačuvani.");
}finally{await env.cleanup();}
