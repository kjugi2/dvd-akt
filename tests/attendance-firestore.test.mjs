import {KEYS} from "../src/pages/permissionsUtils.js";
const testGrants=Object.fromEntries(KEYS.map(key=>[key,3]));
// Tests use only the demo emulator and never access real FireTrack data.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment} from "@firebase/rules-unit-testing";
import {doc,getDocFromServer,setDoc,serverTimestamp} from "firebase/firestore";
import {saveEventAttendanceInDb,saveEventDetailsInDb} from "../src/services/attendanceCore.js";
import {attendanceDrafts,attendanceRange} from "../src/pages/attendanceUtils.js";
import {descriptionPayload,descriptionDraft} from "../src/pages/descriptionUtils.js";
import {eventGroup} from "../src/pages/dogadajiUtils.js";
import {activityStats} from "../src/pages/insightsUtils.js";

if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error("Test pokreni samo kroz Firebase Emulator.");
const config=JSON.parse(readFileSync("firebase.rules-test.json","utf8"));
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules:readFileSync(config.firestore.rules,"utf8")}});
const org="dvd-attendance";
const ref=db=>doc(db,"orgs",org,"dogadaji","event");
const event={id:"event",naziv:"Vježba",pocetak:"2026-12-19T18:00:00Z",kraj:"2026-12-19T20:00:00Z",clanovi:["a","b","c"],clanSudjelovanje:[{id:"a",minutes:60}],vozila:["v"],opis:"Sačuvaj opis"};
try{
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async context=>{
    const db=context.firestore();
    await setDoc(doc(db,"orgs",org),{name:"Test DVD",status:"active"});
    for(const email of ["a@example.test","b@example.test"]){
      await setDoc(doc(db,"userIndex",email),{email,orgId:org,role:"member",active:true});
      await setDoc(doc(db,"orgs",org,"members",email),{email,role:"member",active:true,permissions:testGrants});
    }
    await setDoc(ref(db),{...event,createdAt:serverTimestamp()});
  });
  const a=env.authenticatedContext("a",{email:"a@example.test",email_verified:true}).firestore();
  const b=env.authenticatedContext("b",{email:"b@example.test",email_verified:true}).firestore();
  const outsider=env.authenticatedContext("x",{email:"x@example.test",email_verified:true}).firestore();
  const first=attendanceDrafts(event),second=attendanceDrafts(event);
  const range=attendanceRange("2026-12-19T18:15:00Z","2026-12-19T19:47:00Z");
  first.b={raw:"1:32",range,dirty:true};
  second.c={raw:"45",dirty:true};
  const results=await Promise.allSettled([saveEventAttendanceInDb(a,org,event,first),saveEventAttendanceInDb(b,org,event,second)]);
  assert.equal(results.filter(r=>r.status==="fulfilled").length,1);
  assert.match(String(results.find(r=>r.status==="rejected").reason),/u međuvremenu izmijenjen/);
  const read=async()=>({...((await getDocFromServer(ref(a))).data()),id:"event"});
  let saved=await read();
  const updated=attendanceDrafts(saved);
  updated.b={raw:"1:32",range,dirty:true};
  updated.c={raw:"0:45",dirty:true};
  await saveEventAttendanceInDb(a,org,saved,updated);
  saved=await read();
  assert.equal(saved.opis,event.opis);
  assert.deepEqual(saved.vozila,event.vozila);
  assert.deepEqual(saved.clanovi,event.clanovi);
  assert.deepEqual(saved.clanSudjelovanje.map(r=>[r.id,r.minutes]),[["a",60],["b",92],["c",45]]);
  assert.equal(activityStats([saved]).totals.memberMinutes,197);
  await assert.rejects(()=>saveEventAttendanceInDb(outsider,org,saved,updated));
  await assert.rejects(()=>saveEventDetailsInDb(a,org,event,{naziv:"Stari obrazac",clanSudjelovanje:[]}),/u međuvremenu/);
  await saveEventDetailsInDb(a,org,saved,{naziv:"Uređen naziv",vrstaDogadaja:"youth",clanoviPodmlatka:["a","b"]});
  saved=await read();assert.equal(saved.vrstaDogadaja,"youth");assert.deepEqual(saved.clanoviPodmlatka,["a","b"]);assert.equal(activityStats([saved]).totals.memberMinutes,197);
  await assert.rejects(()=>saveEventDetailsInDb(outsider,org,saved,{naziv:"Nedopušteno"}));
  const formatted=descriptionPayload("** Vježba ** i __opis__");
  await saveEventDetailsInDb(a,org,saved,{vrstaDogadaja:"training",vrstaDogadajaVersion:2,...formatted});
  saved=await read();assert.equal(eventGroup(saved),"training");assert.equal(descriptionDraft(saved),formatted.opisRich);
  await saveEventDetailsInDb(a,org,saved,{vrstaDogadaja:"houseEntry",vrstaDogadajaVersion:2,razlogUlaska:"Pregled opreme"});
  saved=await read();assert.equal(eventGroup(saved),"houseEntry");assert.equal(saved.razlogUlaska,"Pregled opreme");assert.equal(saved.opisRich,formatted.opisRich);
  assert.equal(activityStats([saved]).totals.memberMinutes,197);
  console.log("PROLAZ: individualna vremena, zaštita od istodobnog prepisivanja i dozvole društva.");
}finally{await env.cleanup();}
