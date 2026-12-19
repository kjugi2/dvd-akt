// Isključivo Firestore Emulator. Ne može koristiti projekt firetrack-d9b65.
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, collection, getDoc, getDocs, setDoc, updateDoc, deleteDoc, writeBatch, serverTimestamp } from "firebase/firestore";

const PROJECT = "demo-firetrack";
const SUPER = "fiQ0Iy6XszdCrRa2xCNYsWo9IfX2";
const env = await initializeTestEnvironment({
  projectId: PROJECT,
  firestore: { host: "127.0.0.1", port: 8085, rules: readFileSync("firestore.rules.preview", "utf8") }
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
      await setDoc(doc(db,"orgs",org,"members",email),{email,role,active});
    }
    await setDoc(doc(db,"orgs","dvd-a","clanovi","c1"),{ime:"Test"});
    await setDoc(doc(db,"orgs","dvd-b","clanovi","c2"),{ime:"Test B"});
    await setDoc(doc(db,"orgs","dvd-a","inventure","locked-example"),{status:"locked",createdBy:"seed",mode:"initial",correctsId:""});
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
  await deny("Admin DVD-a ne može sam dodavati korisničke uloge",setDoc(doc(admin,"orgs","dvd-a","members","new@example.test"),{active:true,role:"admin"}));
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

  const newDraft = (uid,correctsId="") => ({status:"draft",mode:"annual",correctsId,createdAt:serverTimestamp(),createdBy:uid,updatedAt:serverTimestamp(),updatedBy:uid});
  await deny("Član ne otključava povijesni zapis kroz novu reviziju",setDoc(doc(member,"orgs","dvd-a","inventure","correction-member"),newDraft("member","locked-example")));
  await ok("Admin može otvoriti korekcijsku reviziju",setDoc(doc(admin,"orgs","dvd-a","inventure","correction-admin"),newDraft("admin","locked-example")));
  await deny("Član ne uređuje povijesnu korekciju",setDoc(doc(member,"orgs","dvd-a","inventure","correction-admin","stavke","r"),{actual:2}));
  await deny("Zaključana stavka se ne prepisuje",updateDoc(doc(admin,"orgs","dvd-a","inventure","locked-example","stavke","row1"),{actual:2}));
  const inv = doc(member,"orgs","dvd-a","inventure","working");
  await ok("Član može otvoriti radnu inventuru",setDoc(inv,newDraft("member")));
  const row = doc(member,"orgs","dvd-a","inventure","working","stavke","r");
  await ok("Član može unositi zatečeno stanje",setDoc(row,{actual:1}));
  await deny("Član ne može zaključati",updateDoc(inv,{status:"locked",lockedAt:serverTimestamp(),lockedBy:"member",updatedAt:serverTimestamp(),updatedBy:"member"}));
  await ok("Admin zaključava",updateDoc(doc(admin,"orgs","dvd-a","inventure","working"),{status:"locked",lockedAt:serverTimestamp(),lockedBy:"admin",updatedAt:serverTimestamp(),updatedBy:"admin"}));
  await deny("Član ne može mijenjati zaključanu stavku",updateDoc(row,{actual:3}));
  await deny("Ni admin ne može prepisati zaključanu reviziju",updateDoc(doc(admin,"orgs","dvd-a","inventure","working"),{status:"draft",updatedAt:serverTimestamp(),updatedBy:"admin"}));
  await ok("Član smije vidjeti zaključanu arhivu",getDoc(inv));
  console.log("PROLAZ: " + passed + " sigurnosnih provjera.");
} finally {
  await env.cleanup();
}
