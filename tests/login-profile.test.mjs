import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {isMobileDevice,rememberAllowed,loginDestination,authError} from "../src/pages/loginUtils.js";
import {personalStatistics,ownAssignments,profilePhone,cleanProfileContact,changedProfileContact,validAvatar} from "../src/pages/profileUtils.js";
import {makeNotices} from "../src/pages/communicationUtils.js";
import {SITE_ORIGIN,LEGACY_ORIGIN,AUTH_ACTION_SETTINGS} from "../src/constants/site.js";
import {directoryQRLink,parseEquipmentScan} from "../src/pages/equipmentDirectoryUtils.js";
import {equipmentQRLink} from "../src/pages/qrUtils.js";
import {inviteLink} from "../src/services/accountAccess.js";
test("Pamćenje je dobrovoljno na mobitelu, nikada na računalu niti za SuperAdmin",()=>{
  assert.equal(isMobileDevice({userAgent:"iPhone"}),true);
  assert.equal(isMobileDevice({platform:"MacIntel",maxTouchPoints:5}),true);
  assert.equal(isMobileDevice({userAgent:"Windows NT",maxTouchPoints:0}),false);
  assert.equal(rememberAllowed(true,true),true);
  assert.equal(rememberAllowed(true,false),false);
  assert.equal(rememberAllowed(false,true),false);
  assert.equal(rememberAllowed(true,true,true),false);
  assert.equal(loginDestination("a",false,"/app/b/popis-opreme?broj=A1"),"/app/a");
  assert.equal(loginDestination("a",false,"/app/a/popis-opreme?broj=A1"),"/app/a/popis-opreme?broj=A1");
  assert.equal(loginDestination("a",false,"https://evil.example/"),"/app/a");
  assert.match(authError("auth/account-exists-with-different-credential"),/postojećim/);
});
test("Osobno vrijeme iz evidencije, samo vlastita sudjelovanja i aktivna zaduženja",()=>{
  const base={pocetak:"2026-03-01T10:00:00",kraj:"2026-03-01T12:00:00",vrstaDogadaja:"intervention"};
  const events=[{...base,clanovi:["x","y"],clanSudjelovanje:[{id:"x",minutes:15},{id:"x",minutes:30},{id:"y",minutes:60}]},{...base,clanovi:["x"],vrstaDogadaja:"training"},{...base,clanovi:["y"]},{...base,pocetak:"2027-01-01T10:00:00",clanovi:["x"]}];
  const s=personalStatistics(events,"x","2026",new Date("2026-12-23"));
  assert.deepEqual([s.events,s.interventions,s.training,s.minutes,s.withoutTime],[2,1,1,30,1]);
  assert.equal(ownAssignments([{clanId:"x",naziv:"Pila"},{clanId:"x",razduzenoDatum:"2026-01-01"},{clanId:"y"}],"x").length,1);
  assert.equal(profilePhone(" +385 91 123 4567 "),"+385 91 123 4567");
  assert.throws(()=>profilePhone("nema"));
});
test("Nova domena za pozivnice, povrat iz e-pošte i QR; stari QR demo i dalje se može čitati",()=>{
  assert.equal(inviteLink("http://localhost:5173","firetrack-d9b65"),SITE_ORIGIN+"/#/registracija");
  assert.equal(inviteLink(LEGACY_ORIGIN,"firetrack-d9b65"),SITE_ORIGIN+"/#/registracija");
  assert.ok(AUTH_ACTION_SETTINGS.url.startsWith(SITE_ORIGIN));
  assert.ok(directoryQRLink("a","A001").startsWith(SITE_ORIGIN));
  assert.ok(equipmentQRLink("a","A001").startsWith(SITE_ORIGIN));
  assert.deepEqual(parseEquipmentScan(equipmentQRLink("a","A001",null,LEGACY_ORIGIN),"a"),{oprema:"A001"});
  const cfg=JSON.parse(readFileSync("firebase.json","utf8")),rc=JSON.parse(readFileSync(".firebaserc","utf8"));
  assert.equal(cfg.hosting.target,"firetrack-hr");
  assert.deepEqual(rc.targets["firetrack-d9b65"].hosting["firetrack-hr"],["firetrack-hr"]);
  assert.match(readFileSync("index.html","utf8"),/<title>FireTrack<\/title>/);
});

test("Kontaktni podaci su odvojeni od prijave i službenih podataka; izmjena je minimalna",()=>{
  assert.deepEqual(cleanProfileContact({telefon:" 091 111 ",email:"a@example.test",adresa:" Ulica 1 ",role:"admin",ime:"A"}),{telefon:"091 111",email:"a@example.test",adresa:"Ulica 1"});
  assert.deepEqual(changedProfileContact({telefon:"091",email:"a@example.test"},{telefon:"091",email:"a@example.test",adresa:"Ulica"}),{adresa:"Ulica"});
  assert.throws(()=>cleanProfileContact({email:"ne-email"}));
  assert.throws(()=>cleanProfileContact({adresa:"x".repeat(181)}));
  assert.equal(validAvatar("data:image/jpeg;base64,AAAA"),true);
  assert.equal(validAvatar(""),true);
  assert.equal(validAvatar("https://example.test/a.jpg"),false);
  assert.equal(validAvatar("data:image/svg+xml;base64,AAAA"),false);
});
test("Obavijest o profilu vidi admin, ne otkriva nove vrijednosti ni tuđu fotografiju",()=>{
  const entry={id:"p",actorEmail:"x@example.test",clanId:"x",fields:["email","adresa"],at:{toMillis:()=>1000}},session={active:true,role:"admin",orgId:"a"};
  const data={profileChanges:[entry],clanovi:[{id:"x",ime:"Ana",prezime:"Test",email:"private@example.test",adresa:"Skriveno"}]};
  const ready={profileChanges:true,clanovi:true};
  const result=makeNotices(session,data,ready).find(x=>x.kind==="profile");
  assert.match(result.title,/Ana Test/);assert.match(result.detail,/E-mail|e-mail/);
  assert.equal(result.to,"/app/a/clanovi?clan=x");
  assert(!JSON.stringify(result).includes("private@example.test"));
  assert(!JSON.stringify(result).includes("Skriveno"));
  assert.equal(makeNotices({...session,role:"member",permissions:{clanovi:3}},data,ready).find(x=>x.kind==="profile"),undefined);
});

test("Profil prikazuje jasne kontrole neovisno o povezivanju; uređivanje članstva ostaje zaštićeno",()=>{
 const page=readFileSync("src/pages/MojProfil.jsx","utf8");
 assert.match(page,/className="ft-profile-primary ft-profile-upload" disabled=\{!!busy\|\|avatar.status!=="ready"\} onClick=\{\(\)=>photoInput.current\?\.click\(\)\}/);
 assert.match(page,/hidden disabled=\{!!busy\|\|avatar.status!=="ready"\}/);
 assert.match(page,/disabled=\{!!busy\|\|!canEditContact\} onClick=\{editContact\}>Uredi podatke/);
 assert.match(page,/isSuperAdmin\?\(avatar.status==="ready"\?avatar.data:null\):member/);
 assert.match(page,/!clanId\?"Račun nije povezan/);
 assert.match(page,/onClick=\{avatar.retry\}/);
});
