// Samo demo Firestore emulator — bez pisanja u produkciju.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {doc,collection,getDoc,getDocs,setDoc,serverTimestamp,updateDoc,deleteDoc} from "firebase/firestore";
import {createVehicleLedgerService} from "../src/services/vehicleLedger.js";
import {ledgerPayload,MILEAGE,MAINTENANCE} from "../src/pages/vehicleLedgerUtils.js";
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules:readFileSync("firestore.rules","utf8")}});
const email=id=>id.toLowerCase()+"@example.test";
const auth=id=>env.authenticatedContext(id,{email:email(id),email_verified:true}).firestore();
const path=(db,org,module,id)=>doc(db,"orgs",org,module,id);
const car={id:"v",model:"MAN",status:"Operativno",kilometraza:"42000"};
const trip=(fromKm,toKm,date="2026-12-20")=>ledgerPayload(MILEAGE,{date,type:"Redovna vožnja",description:"Relacija",driverName:"Test vozač",fromKm,toKm},car);
const service=ledgerPayload(MAINTENANCE,{date:"2026-12-20",type:"Servis",description:"Zamjena ulja",provider:"Test servis",km:42000,nextKm:43000,nextDate:"2027-12-20",cost:"45,50"},car);
const log=s=>console.log("OK:",s);
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();
  for(const org of ["a","b"]){await setDoc(doc(db,"orgs",org),{name:org,status:"active"});await setDoc(path(db,org,"vozila","v"),car);}
  for(const [id,org,role,permissions] of [["admin","a","admin",{}],["driver","a","member",{vozila:1,kilometraza:2}],["reader","a","member",{vozila:1,kilometraza:1}],["mechanic","a","member",{vozila:1,odrzavanjeVozila:3}],["outsider","b","admin",{}],["vehicleOnly","a","member",{vozila:1}]]){
   const data={email:email(id),fullName:id,role,active:true};
   await setDoc(doc(db,"userIndex",email(id)),{...data,orgId:org});
   await setDoc(path(db,org,"members",email(id)),{...data,permissions});
  }
 });
 const admin=auth("admin"),driver=auth("driver"),mechanic=auth("mechanic"),reader=auth("reader");
 const da=createVehicleLedgerService(driver),ma=createVehicleLedgerService(mechanic),aa=createVehicleLedgerService(admin);
 const id=await da.create("a",MILEAGE,trip(42000,42020));
 const snap=await getDoc(path(driver,"a",MILEAGE,id)),old={...snap.data(),id};
 assert.equal(old.distance,20);
 assert.equal((await getDoc(path(driver,"a","kilometrazaStanje","v"))).data().lastKm,42020);
 await da.update("a",MILEAGE,old,trip(42000,42025));
 assert.equal((await getDoc(path(driver,"a","kilometrazaStanje","v"))).data().lastKm,42025);
 log("Vozač može spremiti i izmijeniti zapis sa sažetkom.");
 await assertFails(getDocs(collection(driver,"orgs","a",MAINTENANCE)));
 await assertFails(getDocs(collection(mechanic,"orgs","a",MILEAGE)));
 await assertFails(getDocs(collection(auth("outsider"),"orgs","a",MILEAGE)));
 await assertFails(getDocs(collection(auth("vehicleOnly"),"orgs","a",MILEAGE)));
 await assertSucceeds(getDoc(path(auth("vehicleOnly"),"a","kilometrazaStanje","v")));
 await assertSucceeds(getDoc(path(reader,"a",MILEAGE,id)));
 await assertFails(createVehicleLedgerService(reader).create("a",MILEAGE,trip(42025,42030)));
 await assertFails(setDoc(path(driver,"a",MILEAGE,"unpaired"),{...trip(42025,42030),createdAt:serverTimestamp(),updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(path(driver,"a","kilometrazaStanje","v"),{lastKm:99999,updatedAt:serverTimestamp()}));
 await assertFails(deleteDoc(path(admin,"a","vozila","v")));
 const current={...(await getDoc(path(driver,"a",MILEAGE,id))).data(),id};
 await assertFails(da.remove("a",MILEAGE,current));
 log("Odvojene ovlasti; izravan upis bez sažetka, neovlašteno brisanje i drugi DVD odbijeni.");
 const repair=await ma.create("a",MAINTENANCE,service);
 assert.equal((await getDoc(path(mechanic,"a","odrzavanjeStanje","v"))).data().nextKm,43000);
 assert.equal((await getDoc(path(admin,"a",MAINTENANCE,repair))).data().costCents,4550);
 await assertFails(createVehicleLedgerService(driver).create("a",MAINTENANCE,service));
 await assert.rejects(da.create("a",MILEAGE,trip(42010,42030)),/preklapa/);
 const concurrent=await Promise.allSettled([da.create("a",MILEAGE,trip(42025,42035)),da.create("a",MILEAGE,trip(42025,42035))]);
 assert.equal(concurrent.filter(x=>x.status==="fulfilled").length,1);
 await aa.remove("a",MILEAGE,current);
 assert.equal((await getDoc(path(admin,"a","kilometrazaStanje","v"))).data().count,1);
 const r={...(await getDoc(path(mechanic,"a",MAINTENANCE,repair))).data(),id:repair};
 await ma.remove("a",MAINTENANCE,r);
 assert.equal((await getDoc(path(admin,"a","odrzavanjeStanje","v"))).data().count,0);
 log("Servis, konkurentni unos, ispravak i brisanje čuvaju obje evidencije.");
 console.log("PROLAZ: kilometar knjižica, održavanje i dozvole.");
}finally{await env.cleanup();}
