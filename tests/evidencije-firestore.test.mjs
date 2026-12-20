import {KEYS} from "../src/pages/permissionsUtils.js";
const testGrants=Object.fromEntries(KEYS.map(key=>[key,3]));
// Isključivo Firestore Emulator – nema uvoza produkcijskog Firebase projekta.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { collection,doc,getDocFromServer,getDocsFromServer,setDoc,serverTimestamp } from "firebase/firestore";
import { createBookService } from "../src/services/evidencijeCore.js";
import { equipmentCatalog,stockRows,activeLoan,loanQuantity } from "../src/pages/evidencijaUtils.js";

const env=await initializeTestEnvironment({
  projectId:"demo-firetrack",
  firestore:{host:"127.0.0.1",port:8085,rules:readFileSync("firestore.rules","utf8")},
});
const org="dvd-test";
const col=(db,name)=>collection(db,"orgs",org,name);
const rows=async(db,name)=>(await getDocsFromServer(col(db,name))).docs.map(d=>({...d.data(),id:d.id}));
const check=(label)=>console.log("OK:",label);
try{
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async context=>{
    const db=context.firestore();
    await setDoc(doc(db,"orgs",org),{name:"Test DVD",status:"active"});
    for(const [email,role] of [["a@example.test","admin"],["b@example.test","member"]]){
      await setDoc(doc(db,"userIndex",email),{email,orgId:org,role,active:true});
      await setDoc(doc(db,"orgs",org,"members",email),{email,role,active:true,permissions:testGrants});
    }
    await setDoc(doc(col(db,"clanovi"),"c1"),{ime:"Ana",prezime:"Test",createdAt:serverTimestamp()});
    await setDoc(doc(col(db,"vozila"),"v1"),{tip:"Navalno vozilo",model:"MAN",registracija:"KR TEST",createdAt:serverTimestamp()});
    const asset={naziv:"Pila",kategorija:"Motorne pile",prefix:"MP",kolicina:3,jedinica:"kom",lokacija:"Skladište",stanje:"Ispravno",status:"Na skladištu",createdBy:"seed",updatedBy:"seed",createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
    await setDoc(doc(col(db,"inventar"),"MP001"),{...asset,inv:"MP001",sequence:1});
    await setDoc(doc(col(db,"inventar"),"MP002"),{...asset,inv:"MP002",sequence:2,kolicina:1});
    await setDoc(doc(col(db,"skladiste"),"legacy"),{orgId:org,naziv:"Stara zaliha",ukupno:2,createdAt:serverTimestamp()});
    await setDoc(doc(col(db,"zaduzenja"),"legacy-loan"),{orgId:org,artikalId:"legacy",clanId:"c1",oznaka:"ST001",datumYMD:"2026-01-01",createdAt:serverTimestamp()});
  });
  const a=env.authenticatedContext("a",{email:"a@example.test",email_verified:true}).firestore();
  const b=env.authenticatedContext("b",{email:"b@example.test",email_verified:true}).firestore();
  const outsider=env.authenticatedContext("other",{email:"unknown@example.test",email_verified:true}).firestore();
  const sa=createBookService(a),sb=createBookService(b);
  const target={target:"member",clanId:"c1",datumYMD:"2026-12-20"};
  const request=(id,kolicina=1)=>({...target,rows:[{source:"inventory",itemId:id,kolicina}]});

  await sa.saveControlEquipment(org,{source:"inventory",inventarId:"MP001"});
  const [book]=await rows(a,"kontrolnaKnjiga");
  assert.equal(book.inv,"MP001");
  await assert.rejects(()=>sb.saveControlEquipment(org,{source:"inventory",inventarId:"MP001"}),/već ima kontrolnu knjigu/);
  await assert.rejects(()=>sa.saveControlEquipment(org,{source:"manual",inv:"mp001",naziv:"Pila",kategorija:"Motorne pile"}),/postoji u inventuri/);
  check("Povezivanje kontrolne knjige i zaštita od duplikata");

  // Verify a normal revision increase before testing a concurrent write.
  const lock=doc(col(a,"skladiste"),"__firetrack_book_revision");
  const initialRevision=(await getDocFromServer(lock)).data().version;
  await sb.saveControlEntry(org,book.id,{naziv:"Probni rad",datumYMD:"2026-12-20",clanId:"c1",vrijemeOd:"10:00",vrijemeDo:"10:10"});
  assert.equal((await getDocFromServer(lock)).data().version,initialRevision+1);
  check("Revizijski dokument: redovni upis člana povećava reviziju za jedan");
  await Promise.all([
    sa.saveControlEntry(org,book.id,{naziv:"Probni rad",datumYMD:"2026-12-20",clanId:"c1",voziloId:"v1",vrijemeOd:"12:00",vrijemeDo:"12:10"}),
    sb.saveControlEntry(org,book.id,{naziv:"Vježba",datumYMD:"2026-12-20",clanId:"c1",vrijemeOd:"14:00",vrijemeDo:"14:20"}),
  ]);
  assert.equal((await getDocFromServer(doc(col(a,"kontrolnaKnjiga"),book.id))).data().unosi.length,3);
  assert.equal((await getDocFromServer(lock)).data().version,initialRevision+3);
  await assert.rejects(()=>setDoc(lock,{bookGuard:true,version:initialRevision+3,updatedAt:serverTimestamp()}),e=>e.code==="permission-denied");
  check("Pravila i dalje odbijaju prepisivanje iste revizije");
  await assert.rejects(()=>sa.removeControlEquipment(org,book.id),/povijest/);
  check("Istodobni zapisi rada se ne prepisuju");

  await sa.saveManualStock(org,{inv:"RU001",naziv:"Kaciga",ukupno:2,jedinica:"kom"});
  await assert.rejects(()=>sb.saveManualStock(org,{inv:"MP001",naziv:"Pila duplikat",ukupno:1,jedinica:"kom"}),/postoji u inventuri/);
  const manual=stockRows(await rows(a,"skladiste")).find(r=>r.inv==="RU001");
  await sa.saveLoans(org,{...target,rows:[{source:"inventory",itemId:"MP001",kolicina:2},{source:"manual",itemId:manual.id,kolicina:1}]});
  let loans=await rows(a,"zaduzenja");
  assert.equal(loans.filter(z=>z.inv==="MP001"&&activeLoan(z)).length,1);
  assert.equal(loans.some(z=>z.id==="legacy-loan"),true);
  await assert.rejects(()=>sa.saveLoans(org,request("MP001",2)),/Nema dovoljno/);
  await sa.returnLoan(org,loans.find(z=>z.inv==="MP001").id,"2026-12-21",1);
  loans=await rows(a,"zaduzenja");
  assert.equal(loans.filter(z=>z.inv==="MP001"&&activeLoan(z)).reduce((n,z)=>n+loanQuantity(z),0),1);
  assert.equal(loans.filter(z=>z.inv==="MP001"&&!activeLoan(z)).reduce((n,z)=>n+loanQuantity(z),0),1);
  assert.equal(equipmentCatalog(await rows(a,"inventar"),await rows(a,"skladiste"),loans).find(c=>c.id==="MP001").available,2);
  check("Mješovito zaduženje, povrat dijela količine i očuvana povijest");

  const temporary={...request("MP002"),target:"external",primateljNaziv:"DVD Test",planiraniPovrat:"2026-12-24"};
  const results=await Promise.allSettled([sa.saveLoans(org,request("MP002")),sb.saveTemporaryLoan(org,temporary)]);
  assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
  assert.equal([...(await rows(a,"zaduzenja")),...(await rows(a,"posudbe"))].filter(z=>z.inv==="MP002"&&activeLoan(z)).length,1);
  await sa.saveTemporaryLoan(org,{...request("MP001",2),target:"external",primateljNaziv:"DVD Test",planiraniPovrat:"2026-12-24"});
  const temporaryRow=(await rows(a,"posudbe")).find(z=>z.inv==="MP001");
  assert.equal(temporaryRow.primateljNaziv,"DVD Test");
  assert.equal(temporaryRow.planiraniPovrat,"2026-12-24");
  await assert.rejects(()=>sb.saveLoans(org,request("MP001")),/Nema dovoljno/);
  await sa.returnTemporaryLoan(org,temporaryRow.id,"2026-12-22",1);
  assert.equal((await rows(a,"posudbe")).filter(z=>z.inv==="MP001"&&activeLoan(z)).reduce((n,z)=>n+loanQuantity(z),0),1);
  assert.equal((await rows(a,"zaduzenja")).filter(z=>z.inv==="MP001"&&activeLoan(z)).reduce((n,z)=>n+loanQuantity(z),0),1);
  await sb.saveLoans(org,request("MP001"));
  check("Posudba i zaduženje koriste istu zalihu; djelomični povrat iz posudbi ne mijenja knjigu zaduženja");
  assert.equal((await getDocFromServer(doc(col(a,"inventar"),"MP001"))).data().kolicina,3);
  assert.equal((await rows(a,"inventar")).length,2);
  await assert.rejects(()=>createBookService(outsider).saveLoans(org,request("MP001")));
  check("Istodobno zaduženje zadnjeg komada prolazi samo jednom; inventura ostaje netaknuta i neovlašteni pristup je odbijen");
  console.log("PROLAZ: Firestore funkcionalne provjere knjiga.");
}finally{await env.cleanup();}
