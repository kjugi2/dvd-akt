import test from "node:test";
import assert from "node:assert/strict";
import {cleanOrgSettings,cleanBoard,BOARD_EMPTY,SETTINGS_EMPTY,boardRows,makeNotices} from "../src/pages/communicationUtils.js";
import {mayEdit,mayView,cleanPermissions} from "../src/pages/permissionsUtils.js";
const s={active:true,role:"member",orgId:"a",clanId:"x",permissions:{oglasnaPloca:1,zadaci:1,kalendar:1,atesti:1}};
const now=new Date(2026,11,24,12),ts=n=>({toMillis:()=>n});
const a={id:"a",title:"Nova oprema",body:"Tekst",priority:"normal",pinned:false,archived:false,revision:1,createdAt:ts(3),updatedAt:ts(3)};
const data={oglasnaPloca:[a,{...a,id:"b",archived:true}],zadaci:[{id:"mine",assigneeId:"x",title:"Moj",status:"Za napraviti",due:"2026-12-23"},{id:"other",assigneeId:"y",title:"Tuđi",status:"Za napraviti"}],kalendar:[{id:"rental",kind:"rental",status:"confirmed",start:"2026-12-25T18:00"},{id:"event",kind:"activity",status:"planned",title:"Vježba",start:"2026-12-25T18:00"}],clanovi:[{id:"secret",ime:"Osobno",lijecnicki:"2026-12-23"}],atesti:[{id:"atest",naziv:"Boca",vrijediDoYMD:"2026-12-23"}]};
const ready=Object.fromEntries(Object.keys(data).map(k=>[k,true]));
test("Objave imaju provjerene granice i arhivu; prikvačene su prve",()=>{
 assert.throws(()=>cleanBoard(BOARD_EMPTY));assert.throws(()=>cleanBoard({...a,body:"x".repeat(4001)}));
 assert.equal(cleanBoard({...a,title:" Naslov "}).title,"Naslov");
 assert.deepEqual(boardRows([a,{...a,id:"pin",pinned:true,createdAt:ts(1)},{...a,id:"archive",archived:true}]).map(r=>r.id),["pin","a"]);
 assert.deepEqual(boardRows(data.oglasnaPloca,true).map(r=>r.id),["b"]);
});
test("Službeni podaci ne uključuju promjenu uloge ili statusa; OIB je tekst",()=>{
 const value=cleanOrgSettings({...SETTINGS_EMPTY,oib:"01234567890",pushEnabled:false,role:"admin",status:"inactive"});
 assert.equal(value.oib,"01234567890");assert.equal(value.pushEnabled,false);assert.equal(value.role,undefined);assert.equal(value.status,undefined);
 assert.throws(()=>cleanOrgSettings({oib:1}));assert.throws(()=>cleanOrgSettings({website:"javascript:alert(1)"}));
 assert.equal(cleanOrgSettings({}).pushEnabled,true);
 assert.equal(mayView(s,"oglasnaPloca"),true);assert.equal(mayEdit(s,"oglasnaPloca"),false);
 assert.equal(cleanPermissions({postavkeDrustva:2}).postavkeDrustva,2);
});
test("Centar prikazuje samo dopuštene evidencije, samo vlastite zadatke i bez privatnog najma",()=>{
 const result=makeNotices(s,data,ready,now);
 assert.deepEqual(new Set(result.map(r=>r.kind)),new Set(["board","task","calendar","deadline"]));
 assert.equal(result.length,4);assert(!JSON.stringify(result).includes("Tuđi"));assert(!JSON.stringify(result).includes("secret"));assert(!JSON.stringify(result).includes("rental"));
 assert(result.every(r=>r.to.startsWith("/app/a/")));
 assert.equal(makeNotices({...s,permissions:{}},data,ready,now).length,0);
 assert.equal(makeNotices({...s,active:false},data,ready,now).length,0);
 assert.equal(makeNotices(s,data,{},now).length,0);
});
test("Izmjena objave dobiva novu potvrdu čitanja, ostale ne mijenjaju identitet",()=>{
 const before=makeNotices(s,data,ready,now),after=makeNotices(s,{...data,oglasnaPloca:[{...a,revision:2}]},ready,now);
 assert.notEqual(before.find(r=>r.kind==="board").key,after.find(r=>r.kind==="board").key);
 assert.deepEqual(before.filter(r=>r.kind!=="board").map(r=>r.key),after.filter(r=>r.kind!=="board").map(r=>r.key));
});
