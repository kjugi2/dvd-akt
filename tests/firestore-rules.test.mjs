import {KEYS} from "../src/pages/permissionsUtils.js";
import {DEFAULT_INVENTORY_PREFIXES,NUMERIC_COUNTER} from "../src/pages/inventoryNumbering.js";
const testGrants=Object.fromEntries(KEYS.map(key=>[key,3]));
// Isključivo Firestore Emulator. Ne može koristiti projekt firetrack-d9b65.
import assert from "node:assert/strict";
import { saveAsset, saveLocation, editInventoryLocation, removeInventoryLocation, saveNumberingSettings, changeInventoryCategory, createInventory, saveInventory, closeInventory, loadInventories } from "../src/services/inventar.js";
import { locationOptions, locationEditPlan, locationConfigId } from "../src/pages/inventoryLocations.js";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp } from "firebase/firestore";

const PROJECT = "demo-firetrack";
const SUPER = "emulator-superadmin";
const productionRules = readFileSync("firestore.rules", "utf8");
// Zamjena isključivo u memoriji demo emulatora; produkcijski identitet se ne mijenja.
const testRules = productionRules.replace(/request\.auth\.uid == '[^']+'/, "request.auth.uid == '" + SUPER + "'");
assert.notEqual(testRules, productionRules);
const env = await initializeTestEnvironment({
  projectId: PROJECT,
  firestore: { host: "127.0.0.1", port: 8085, rules: testRules }
});
let passed = 0;
const ok = async (label, p) => { await assertSucceeds(p); passed++; console.log("OK:", label); };
const deny = async (label, p) => { await assertFails(p); passed++; console.log("OK (odbijeno):", label); };
try {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    for (const [org, status] of [["dvd-a","active"],["dvd-b","active"],["dvd-inactive","inactive"]]) await setDoc(doc(db,"orgs",org),{name:org,status});
    for (const [email, org, role, active] of [
      ["admin@example.test","dvd-a","admin",true],
      ["member@example.test","dvd-a","member",true],
      ["other@example.test","dvd-b","admin",true],
      ["disabled@example.test","dvd-a","member",false],
      ["inactive@example.test","dvd-inactive","admin",true],
      ["unverified@example.test","dvd-a","admin",true],
    ]) {
      await setDoc(doc(db,"userIndex",email),{email,orgId:org,role,active});
      await setDoc(doc(db,"orgs",org,"members",email),{email,role,active,permissions:testGrants});
    }
    await setDoc(doc(db,"orgs","dvd-a","clanovi","c1"),{ime:"Test"});
    await setDoc(doc(db,"orgs","dvd-b","clanovi","c2"),{ime:"Test B"});
    await setDoc(doc(db,"orgs","dvd-a","inventure","locked-example"),{status:"locked",createdBy:"seed",mode:"initial",correctsId:"",rootId:"locked-example",revision:1,date:"2025-12-31",generation:"",chunkCount:0,rowCount:0});
    await setDoc(doc(db,"orgs","dvd-a","inventure","locked-example","stavke","row1"),{actual:1});
  });
  const auth = (uid,email,verified=true) => env.authenticatedContext(uid,{email,email_verified:verified}).firestore();
  const superDb = auth(SUPER,"super@example.test",false);
  const admin = auth("admin","admin@example.test");
  const member = auth("member","member@example.test");
  const other = auth("other","other@example.test");
  const disabled = auth("disabled","disabled@example.test");
  const inactive = auth("inactive","inactive@example.test");
  const unverified = auth("unverified","unverified@example.test",false);
  const outsider = auth("outsider","outsider@example.test");
  const anon = env.unauthenticatedContext().firestore();

  await ok("SuperAdmin može pregledati sva društva",getDocs(collection(superDb,"orgs")));
  await ok("SuperAdmin može čitati članstvo",getDoc(doc(superDb,"userIndex","admin@example.test")));
  await ok("Član čita svoj indeks",getDoc(doc(member,"userIndex","member@example.test")));
  await deny("Član ne čita tuđi indeks",getDoc(doc(member,"userIndex","admin@example.test")));
  await deny("Član ne može sebi dodijeliti admin ulogu",updateDoc(doc(member,"userIndex","member@example.test"),{role:"admin"}));
  await deny("Admin DVD-a ne može dodati nepotpuno članstvo bez indeksa",setDoc(doc(admin,"orgs","dvd-a","members","new@example.test"),{active:true,role:"admin"}));
  await deny("Član ne može pregledati popis svih DVD-ova",getDocs(collection(member,"orgs")));
  await ok("Član čita članove svojeg DVD-a",getDoc(doc(member,"orgs","dvd-a","clanovi","c1")));
  await ok("Član uređuje obične podatke svojeg DVD-a",updateDoc(doc(member,"orgs","dvd-a","clanovi","c1"),{ime:"Test izmjena"}));
  await deny("Član ne čita podatke drugog DVD-a",getDoc(doc(member,"orgs","dvd-b","clanovi","c2")));
  await deny("Član ne piše u drugi DVD",setDoc(doc(member,"orgs","dvd-b","clanovi","new"),{ime:"Test"}));
  await deny("Admin drugog DVD-a ne čita ovo društvo",getDoc(doc(other,"orgs","dvd-a","clanovi","c1")));
  await deny("Neaktivni član nema pristup",getDoc(doc(disabled,"orgs","dvd-a","clanovi","c1")));
  await deny("Neaktivno društvo nema pristup",getDoc(doc(inactive,"orgs","dvd-inactive")));
  await deny("Nepotvrđeni e-mail nema pristup",getDoc(doc(unverified,"orgs","dvd-a","clanovi","c1")));
  await deny("Nepozvani korisnik nema pristup",getDoc(doc(outsider,"orgs","dvd-a","clanovi","c1")));
  await deny("Anonimni korisnik nema pristup",getDoc(doc(anon,"orgs","dvd-a","clanovi","c1")));
  await deny("Nepoznati put nije otvoren članovima",setDoc(doc(member,"unknown","test"),{hello:true}));

  const newAsset = {inv:"A001",prefix:"A",sequence:1,naziv:"Mlaznica",kategorija:"Armature",
    kolicina:1,jedinica:"kom",lokacija:"Skladište",stanje:"Ispravno",status:"Na skladištu",
    createdAt:serverTimestamp(),createdBy:"member",updatedAt:serverTimestamp(),updatedBy:"member"};
  const asset = doc(member,"orgs","dvd-a","inventar","A001");
  const counter = doc(member,"orgs","dvd-a","inventarBrojaci","A");
  await deny("Dodavanje inventarskog broja bez transakcijskog brojača",setDoc(asset,newAsset));
  await deny("Brojač se ne može pomaknuti bez inventarske stavke",setDoc(counter,{sequence:1,lastAssetId:"A001",updatedAt:serverTimestamp()}));
  const batch = writeBatch(member);
  batch.set(asset,newAsset);batch.set(counter,{sequence:1,lastAssetId:"A001",updatedAt:serverTimestamp()});
  await ok("Član dodaje jedinstvenu stavku i brojač zajedno",batch.commit());
  await deny("Inventarski broj se ne može izmijeniti",updateDoc(asset,{inv:"A002",updatedBy:"member",updatedAt:serverTimestamp()}));
  await deny("Fizičko brisanje inventarske stavke nije dopušteno",deleteDoc(asset));
  await ok("Član uređuje postojeću opremu",updateDoc(asset,{naziv:"Mlaznica C52",updatedBy:"member",updatedAt:serverTimestamp()}));

  const gen = "ABCDEFGHIJKLMNOPQRST";
  const newDraft = (uid,id,correctsId="") => ({status:"draft",mode:correctsId?"initial":"annual",correctsId,
    rootId:correctsId||id,revision:correctsId?2:1, generation:"",chunkCount:0,rowCount:0,editVersion:0,
    date:"2026-12-19",commission:["Član"],createdAt:serverTimestamp(),createdBy:uid,updatedAt:serverTimestamp(),updatedBy:uid});
  await deny("Član ne otključava povijesni zapis kroz novu reviziju",setDoc(doc(member,"orgs","dvd-a","inventure","correction-member"),newDraft("member","correction-member","locked-example")));
  await ok("Admin može otvoriti korekcijsku reviziju",setDoc(doc(admin,"orgs","dvd-a","inventure","correction-admin"),newDraft("admin","correction-admin","locked-example")));
  await deny("Član ne uređuje povijesnu korekciju",setDoc(doc(member,"orgs","dvd-a","inventure","correction-admin","stavke",gen+"_0"),{generation:gen,index:0,rows:[{actual:2}]}));
  await deny("Član ne može otkazati radnu korekciju",updateDoc(doc(member,"orgs","dvd-a","inventure","correction-admin"),{status:"cancelled",editVersion:1,updatedAt:serverTimestamp(),updatedBy:"member"}));
  await deny("Zaključana stavka se ne prepisuje",updateDoc(doc(admin,"orgs","dvd-a","inventure","locked-example","stavke","row1"),{actual:2}));
  const inv = doc(member,"orgs","dvd-a","inventure","working");
  await ok("Član može otvoriti radnu inventuru",setDoc(inv,newDraft("member","working")));
  const row = doc(member,"orgs","dvd-a","inventure","working","stavke",gen+"_0");
  const lock = (uid,editVersion) => ({status:"locked",editVersion,lockedAt:serverTimestamp(),lockedBy:uid,updatedAt:serverTimestamp(),updatedBy:uid});
  await deny("Ni admin ne zaključava nepotpunu inventuru",updateDoc(doc(admin,"orgs","dvd-a","inventure","working"),lock("admin",1)));
  await deny("Ne može se aktivirati generacija bez stavki",updateDoc(inv,{generation:gen,chunkCount:1,rowCount:1,editVersion:1,updatedBy:"member",updatedAt:serverTimestamp()}));
  await ok("Član može unositi zatečeno stanje",setDoc(row,{generation:gen,index:0,rows:[{actual:1}]}));
  await ok("Član aktivira spremljene stavke",updateDoc(inv,{generation:gen,chunkCount:1,rowCount:1,editVersion:1,updatedBy:"member",updatedAt:serverTimestamp()}));
  await deny("Stavka aktivne generacije se ne može prepisati",updateDoc(row,{rows:[{actual:3}]}));
  await deny("Ne može se dodati dio aktivnoj generaciji",setDoc(doc(member,"orgs","dvd-a","inventure","working","stavke",gen+"_1"),{generation:gen,index:1,rows:[{actual:8}]}));
  await deny("Član ne može zaključati",updateDoc(inv,lock("member",2)));
  await ok("Admin zaključava",updateDoc(doc(admin,"orgs","dvd-a","inventure","working"),lock("admin",2)));
  await deny("Član ne može mijenjati zaključanu stavku",updateDoc(row,{rows:[{actual:3}]}));
  await deny("Ni admin ne može prepisati zaključanu reviziju",updateDoc(doc(admin,"orgs","dvd-a","inventure","working"),{status:"draft",editVersion:3,updatedAt:serverTimestamp(),updatedBy:"admin"}));
  await ok("Član smije vidjeti zaključanu arhivu",getDoc(inv));

  // Puni tok stvarnog servisa aplikacije, u drugom izoliranom društvu.
  const orgId = "dvd-b";
  const data = {naziv:"Mlaznica",kategorija:"Armature",kolicina:2,jedinica:"kom",lokacija:"Skladište",stanje:"Ispravno",status:"Na skladištu"};
  const numbers = await Promise.all([saveAsset(other,orgId,"other",data),saveAsset(other,orgId,"other",{...data,naziv:"Razdjelnica"})]);
  assert.deepEqual(numbers.sort(),["A001","A002"]); passed++; console.log("OK: Istodobni unosi dobivaju dva različita inventarska broja");
  const stored = await getDoc(doc(other,"orgs",orgId,"inventar","A001"));
  await saveAsset(other,orgId,"other",{...stored.data(),id:"A001",kolicina:3});
  assert.equal((await getDoc(stored.ref)).data().kolicina,3); passed++; console.log("OK: Stvarna izmjena imovine spremljena");
  const rows = Array.from({length:45},(_,i)=>({...data,id:"TEST"+i,inv:"TEST"+i,locationLabel:"Skladište",actual:2,actualCondition:"Ispravno",actualNote:"",previousQty:null}));
  const metadata = {date:"2026-12-19",orgName:"DVD Test",scopeKey:"",scopeLabel:"Cijelo društvo",category:"",commission:["Član"],note:"",mode:"initial",previousId:"",previousDate:"",previousRevision:null,correctionReason:"",rows};
  const draft = await createInventory(other,orgId,"other",metadata);
  const saved = await saveInventory(other,orgId,"other",draft);
  let loaded = await loadInventories(other,orgId);
  assert.equal(loaded.drafts[0].rows.length,45);
  assert.equal(loaded.drafts[0].chunkCount,3);
  assert.equal(loaded.drafts[0].rows[44].actual,2);
  passed++; console.log("OK: 45 stavki spremljeno u tri dijela i ponovno učitano");
  await assert.rejects(saveInventory(other,orgId,"other",{...draft,note:"Zastarjela izmjena"}),/izmijenjena/);
  loaded=await loadInventories(other,orgId);
  assert.equal(loaded.drafts[0].note,""); passed++; console.log("OK: Zastarjela verzija ne prepisuje spremljene izmjene");
  await closeInventory(other,orgId,"other",saved,"locked");
  loaded = await loadInventories(other,orgId);
  const original=loaded.archive[0];
  assert.equal(loaded.drafts.length,0);
  assert.equal(original.rows.length,45);
  await saveAsset(other,orgId,"other",{...data,naziv:"Nova nabava"});
  assert.equal((await loadInventories(other,orgId)).archive[0].rows.length,45);
  passed++; console.log("OK: Nova nabava ne mijenja zaključani zapisnik");
  const correction=await createInventory(other,orgId,"other",{...original,correctionReason:"Ispravak količine",rows:original.rows.map((r,i)=>i===0?{...r,actual:1}:r)},original);
  const correctionSaved=await saveInventory(other,orgId,"other",correction);
  await closeInventory(other,orgId,"other",correctionSaved,"locked");
  loaded=await loadInventories(other,orgId);
  assert.equal(loaded.archive.length,1);
  assert.equal(loaded.archive[0].revision,2);
  assert.equal(loaded.archive[0].rows[0].actual,1);
  assert.equal(loaded.archive[0].versions[0].rows[0].actual,2);
  passed++; console.log("OK: Ispravak stvara reviziju 2, revizija 1 ostaje sačuvana");
  const annual=await createInventory(other,orgId,"other",{...metadata,mode:"annual",date:"2027-12-19",previousId:loaded.archive[0].docId,previousDate:loaded.archive[0].date,previousRevision:2});
  const annualSaved=await saveInventory(other,orgId,"other",annual);
  loaded=await loadInventories(other,orgId);
  assert.equal(loaded.drafts[0].previousRows[0].actual,1);
  await closeInventory(other,orgId,"other",annualSaved,"cancelled");
  assert.equal((await loadInventories(other,orgId)).drafts.length,0);
  passed++; console.log("OK: Godišnja inventura dohvaća posljednju reviziju; odustajanje ne briše arhivu");
  const flex={...data,naziv:"Oprema bez broja",lokacija:"Ormar A",podlokacija:"Polica 1",voziloId:"",numberMode:"later"};
  const flexId=await saveAsset(other,orgId,"other",flex);
  const flexRef=doc(other,"orgs",orgId,"inventar",flexId);
  assert.match(flexId,/^item_[A-Za-z0-9]{20}$/);
  assert.equal((await getDoc(flexRef)).data().inv,"");
  await saveLocation(other,orgId,"other",{name:"Ormar A",vehicleId:"",positions:["Polica 1","Polica 2"]});
  await saveAsset(other,orgId,"other",{...flex,id:flexId,numberMode:"manual",numberInput:"A004"});
  assert.equal((await getDoc(flexRef)).data().inv,"A004");
  await assert.rejects(saveAsset(other,orgId,"other",{...flex,numberMode:"manual",numberInput:"a 004"}),/već je dodijeljen/);
  const autoId=await saveAsset(other,orgId,"other",{...flex,numberMode:"auto"});
  assert.equal((await getDoc(doc(other,"orgs",orgId,"inventar",autoId))).data().inv,"A005");
  await saveAsset(other,orgId,"other",{...flex,id:flexId,numberMode:"manual",numberInput:"DVD-12",lokacija:"Spremište",podlokacija:"Polica 3"});
  const moved=(await getDoc(flexRef)).data();
  assert.equal(moved.inv,"DVD-12");assert.deepEqual(moved.previousInv,["A004"]);assert.equal(moved.lokacija,"Spremište");
  const movements=await getDocs(collection(other,"orgs",orgId,"inventarPremjestanja"));
  assert.equal(movements.size,1);assert.equal(movements.docs[0].data().from.lokacija,"Ormar A");
  await deny("Premještanje bez zapisa povijesti odbijeno",updateDoc(flexRef,{lokacija:"Ured",updatedAt:serverTimestamp(),updatedBy:"other"}));
  await deny("Stara oznaka ne može se osloboditi",deleteDoc(doc(other,"orgs",orgId,"inventarOznake","A004")));
  await deny("Drugi DVD ne može čitati lokacije",getDocs(collection(member,"orgs",orgId,"inventarLokacije")));
  const oldRef=doc(other,"orgs",orgId,"inventar","A001");
  await saveAsset(other,orgId,"other",{id:"A001",numberMode:"manual",numberInput:"DVD-01"});
  assert.equal((await getDoc(oldRef)).data().inv,"DVD-01");
  await assert.rejects(saveAsset(other,orgId,"other",{...flex,numberMode:"manual",numberInput:"A001"}),/već je dodijeljen/);
  passed+=7;console.log("OK: Brzi unos, opcionalni broj, automatski broj preskače zauzetu oznaku, premještanje i povijesni brojevi.");
  // Prilagođene serije su zasebne po društvu, a isti prefiks dijeli isti brojač.
  const prefsRef=doc(other,"orgs",orgId,"inventarPostavke","numeriranje");
  const prefs={...DEFAULT_INVENTORY_PREFIXES,Armature:"ML-",Cijevi:"ML-",Alati:""};
  await saveNumberingSettings(other,orgId,"other",prefs);
  await assert.rejects(saveNumberingSettings(other,orgId,"other",prefs),/netko promijenio/);
  const numberOf=async id=>(await getDoc(doc(other,"orgs",orgId,"inventar",id))).data().inv;
  await saveAsset(other,orgId,"other",{...flex,numberMode:"manual",numberInput:"ML-001"});
  const customId=await saveAsset(other,orgId,"other",{...flex,numberMode:"auto"});
  assert.equal(await numberOf(customId),"ML-002");
  assert.equal(await numberOf(await saveAsset(other,orgId,"other",{...flex,kategorija:"Cijevi",numberMode:"auto"})),"ML-003");
  assert.equal(await numberOf(await saveAsset(other,orgId,"other",{...flex,kategorija:"Alati",numberMode:"auto"})),"001");
  assert.equal((await getDoc(doc(other,"orgs",orgId,"inventarBrojaci",NUMERIC_COUNTER))).data().sequence,1);
  await deny("Nevaljani prilagođeni prefiks",setDoc(prefsRef,{prefixes:{...prefs,Armature:"A/1"},updatedAt:serverTimestamp(),updatedBy:"other"}));
  await deny("Drugi DVD ne može čitati postavke numeriranja",getDoc(doc(member,"orgs",orgId,"inventarPostavke","numeriranje")));
  await deny("Drugi DVD ne može uređivati postavke",setDoc(doc(member,"orgs",orgId,"inventarPostavke","numeriranje"),{prefixes:prefs,updatedAt:serverTimestamp(),updatedBy:"member"}));
  await deny("Postavke numeriranja se ne brišu",deleteDoc(prefsRef));
  await env.withSecurityRulesDisabled(async c=>{
    await setDoc(doc(c.firestore(),"userIndex","inventory-viewer@example.test"),{email:"inventory-viewer@example.test",orgId,role:"member",active:true});
    await setDoc(doc(c.firestore(),"orgs",orgId,"members","inventory-viewer@example.test"),{email:"inventory-viewer@example.test",role:"member",active:true,permissions:{inventar:1}});
  });
  const inventoryViewer=auth("inventory-viewer","inventory-viewer@example.test");
  const vRef=doc(inventoryViewer,"orgs",orgId,"inventarPostavke","numeriranje");
  await ok("Pregled inventure čita prefikse",getDoc(vRef));
  await deny("Pregled ne uređuje prefikse",setDoc(vRef,{prefixes:prefs,updatedAt:serverTimestamp(),updatedBy:"inventory-viewer"}));
  await saveNumberingSettings(other,orgId,"other",DEFAULT_INVENTORY_PREFIXES,(await getDoc(prefsRef)).data().updatedAt);
  assert.equal(await numberOf(await saveAsset(other,orgId,"other",{...flex,numberMode:"auto"})),"A006");
  await saveNumberingSettings(other,orgId,"other",prefs,(await getDoc(prefsRef)).data().updatedAt);
  assert.equal(await numberOf(await saveAsset(other,orgId,"other",{...flex,numberMode:"auto"})),"ML-004");
  assert.equal(await numberOf(customId),"ML-002");
  assert.equal(await numberOf(await saveAsset(other,orgId,"other",data)),"ML-005");
  const together=await Promise.all([
    saveAsset(other,orgId,"other",{...flex,numberMode:"auto"}),
    saveAsset(other,orgId,"other",{...flex,kategorija:"Cijevi",numberMode:"auto"}),
  ]);
  assert.deepEqual((await Promise.all(together.map(numberOf))).sort(),["ML-006","ML-007"]);
  passed+=9;console.log("OK: Prilagođeni prefiksi, zajednički brojač, numeriranje bez slova, očuvanje oznaka i nastavak prethodne serije.");
  // Dinamičke kategorije i ista konfiguracija numeriranja po društvu.
  const categorySettings=async()=>{const v=(await getDoc(prefsRef)).data();return {...v,hidden:v.hidden||[]};};
  await changeInventoryCategory(other,orgId,"other",await categorySettings(),"add","","Hidraulični alati","HA-");
  const categoryItem=await saveAsset(other,orgId,"other",{...flex,kategorija:"Hidraulični alati",lokacija:"Kategorije test",numberMode:"auto"});
  const categoryItemRef=doc(other,"orgs",orgId,"inventar",categoryItem);
  assert.equal(await numberOf(categoryItem),"HA-001");
  await changeInventoryCategory(other,orgId,"other",await categorySettings(),"rename","Hidraulični alati","Tehnička oprema");
  assert.equal((await getDoc(categoryItemRef)).data().kategorija,"Tehnička oprema");
  assert.equal(await numberOf(categoryItem),"HA-001");
  await assert.rejects(saveAsset(other,orgId,"other",{...flex,kategorija:"Hidraulični alati",numberMode:"later"}),/aktivnu kategoriju/);
  const oldSettings=await categorySettings();
  await changeInventoryCategory(other,orgId,"other",oldSettings,"hide","Tehnička oprema","Armature");
  assert.equal((await getDoc(categoryItemRef)).data().kategorija,"Armature");
  assert.equal(await numberOf(categoryItem),"HA-001");
  await changeInventoryCategory(other,orgId,"other",await categorySettings(),"restore","Tehnička oprema");
  assert.equal(await numberOf(await saveAsset(other,orgId,"other",{...flex,kategorija:"Tehnička oprema",lokacija:"Kategorije test",numberMode:"auto"})),"HA-002");
  const memberPrefs=doc(member,"orgs","dvd-a","inventarPostavke","numeriranje");
  await deny("Član ne dodaje kategorije bez administratorskih ovlasti",setDoc(memberPrefs,{prefixes:{...DEFAULT_INVENTORY_PREFIXES,Nova:"N"},hidden:[],updatedAt:serverTimestamp(),updatedBy:"member"}));
  await deny("Član ne skriva kategorije bez administratorskih ovlasti",setDoc(memberPrefs,{prefixes:DEFAULT_INVENTORY_PREFIXES,hidden:["Armature"],updatedAt:serverTimestamp(),updatedBy:"member"}));
  passed+=7;console.log("OK: Dinamičke kategorije, premještanje stavki bez promjene oznaka i nastavak zajedničkog brojača.");
  // Uređivač lokacija: promjene zauzetih pozicija ne brišu opremu ni povijest.
  const readRows=async key=>(await getDocs(collection(other,"orgs",orgId,key))).docs.map(d=>({...d.data(),id:d.id}));
  const readLocation=async name=>locationOptions(await readRows("inventarLokacije"),[],await readRows("inventar")).find(o=>o.name===name);
  const renameLocation=async (oldName,name,rows)=>{
    const original=await readLocation(oldName),assets=await readRows("inventar");
    const plan=locationEditPlan(original,name,"",rows,assets);
    await editInventoryLocation(other,orgId,"other",{original,name,vehicleId:"",rows,approvedMoves:plan.moves});
  };
  await saveLocation(other,orgId,"other",{name:"Test polica",vehicleId:"",positions:["Boks 1","Boks 2"]});
  const positionAsset=await saveAsset(other,orgId,"other",{...flex,lokacija:"Test polica",podlokacija:"Boks 1",numberMode:"manual",numberInput:"TEST-P1"});
  const posRef=doc(other,"orgs",orgId,"inventar",positionAsset);
  const originalLocation=await readLocation("Test polica");
  await assert.rejects(removeInventoryLocation(other,orgId,"other",originalLocation),/premjesti opremu/);
  const positionRows=[{original:"Boks 1",name:"Prednji boks"},{original:"Boks 2",name:"Boks 2"}];
  await renameLocation("Test polica","Test polica",positionRows);
  assert.equal((await getDoc(posRef)).data().podlokacija,"Prednji boks");
  await renameLocation("Test polica","Test polica",[{original:"Boks 2",name:"Boks 2"}]);
  assert.equal((await getDoc(posRef)).data().podlokacija,"");
  await renameLocation("Test polica","Novo spremište",[{original:"Boks 2",name:"Boks 2"}]);
  const finalAsset=(await getDoc(posRef)).data();
  assert.equal(finalAsset.lokacija,"Novo spremište");assert.equal(finalAsset.inv,"TEST-P1");
  assert(!(await readLocation("Test polica")));
  assert.equal((await readRows("inventarPremjestanja")).filter(m=>m.assetId===positionAsset).length,3);
  const unused=await readLocation("Ured");
  await removeInventoryLocation(other,orgId,"other",unused);
  assert(!(await readLocation("Ured")));
  const hiddenRef=doc(other,"orgs",orgId,"inventarLokacije",locationConfigId("Ured"));
  assert.equal((await getDoc(hiddenRef)).data().hidden,true);
  await env.withSecurityRulesDisabled(async c=>{
    await setDoc(doc(c.firestore(),"userIndex","inventory-editor@example.test"),{email:"inventory-editor@example.test",orgId,role:"member",active:true});
    await setDoc(doc(c.firestore(),"orgs",orgId,"members","inventory-editor@example.test"),{email:"inventory-editor@example.test",role:"member",active:true,permissions:{inventar:2}});
  });
  const inventoryEditor=auth("inventory-editor","inventory-editor@example.test");
  const invalidHidden={name:"Skladište",vehicleId:"",positions:[],hidden:true,updatedAt:serverTimestamp(),updatedBy:"inventory-editor"};
  await deny("Samo ovlašteni mogu ukloniti lokacije",setDoc(doc(inventoryEditor,"orgs",orgId,"inventarLokacije",locationConfigId("Skladište")),invalidHidden));
  await deny("Drugi DVD ne može ukloniti lokaciju",setDoc(doc(member,"orgs",orgId,"inventarLokacije",locationConfigId("Skladište")),{...invalidHidden,updatedBy:"member"}));
  await deny("Uklonjena lokacija ne može imati pozicije",setDoc(hiddenRef,{...invalidHidden,name:"Ured",positions:["Polica"],updatedBy:"other"}));
  passed+=9;console.log("OK: Uređivanje zadanih i zauzetih pozicija, premještanje bez gubitka opreme, povijest i dozvole.");
  console.log("PROLAZ: " + passed + " sigurnosnih i funkcionalnih provjera.");
} finally {
  await env.cleanup();
}
