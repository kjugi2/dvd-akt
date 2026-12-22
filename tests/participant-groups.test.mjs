import test from "node:test";
import assert from "node:assert/strict";
import {membershipGroup,displayMemberRole,filterMembers,MEMBER_ROLES,memberPayload} from "../src/pages/clanoviUtils.js";
import {participantGroups,participationCounts} from "../src/pages/participantUtils.js";
import {readFileSync} from "node:fs";
const people=[
 {id:"a",ime:"Željko",prezime:"Antić",uloga:"Operativni član",duznosti:["Zapovjednik"]},
 {id:"b",ime:"Ana",prezime:"Žagar",uloga:"Operativni"},
 {id:"c",ime:"Mia",prezime:"Horvat",uloga:"Vatrogasna mladež"},
 {id:"d",ime:"Ivana",prezime:"Petrić",uloga:"Izvršni (djelatni) član"},
 {id:"e",ime:"Branko",prezime:"Kovač",uloga:"Nepoznata uloga"},
];
const date="2026-12-20T08:00:00Z",end="2026-12-20T09:00:00Z",now=new Date("2026-12-22T00:00:00Z");
test("Tri vrste članstva, uključujući stare izvršne i mladež bez migracije podataka",()=>{
 assert.deepEqual(MEMBER_ROLES,["Operativni","Neoperativni","Podmladak / mladež"]);
 assert.deepEqual(people.map(membershipGroup),["operational","operational","youth","nonoperational","nonoperational"]);
 assert.deepEqual(people.map(p=>displayMemberRole(p.uloga)),["Operativni","Operativni","Podmladak / mladež","Neoperativni","Nepoznata uloga"]);
 assert.deepEqual(memberPayload(people[0]).duznosti,["Zapovjednik"]);
 assert.equal(memberPayload(people[3]).uloga,"Neoperativni");
 assert.deepEqual(filterMembers(people,{group:"nonoperational",sort:"name"}).map(c=>c.id),["e","d"]);
 assert.deepEqual(filterMembers(people,{sort:"name"}).map(c=>c.id),["b","e","d","c","a"]);
 assert.deepEqual(filterMembers(people,{sort:"surname"}).map(c=>c.id),["a","c","e","d","b"]);
});
test("Najaktivniji unutar pojedine skupine, bez duplikata ili budućih događaja",()=>{
 const past={pocetak:date,kraj:end,clanovi:["a","a","b","d"],clanSudjelovanje:[{id:"a",minutes:60}]};
 const events=[{id:"1",...past},{id:"1",...past},{id:"2",pocetak:date,kraj:end,clanovi:["a","d"]},{id:"3",pocetak:"2027-01-01",clanovi:["b"]},{id:"4",clanovi:["b"]},{id:"5",pocetak:date,kraj:"2027-01-01",clanovi:["b"]},{id:"exclude",...past}];
 const counts=participationCounts(events,now,"exclude");
 assert.deepEqual([...counts],[["a",2],["b",1],["d",2]]);
 const ids=opts=>participantGroups(people,{counts,...opts}).map(g=>[g.id,g.members.map(m=>m.id)]);
 assert.deepEqual(ids({}),[["operational",["a","b"]],["nonoperational",["d","e"]]]);
 assert.deepEqual(ids({sort:"name"}),[["operational",["b","a"]],["nonoperational",["e","d"]]]);
 assert.deepEqual(ids({group:"youth"}),[["youth",["c"]]]);
 assert.deepEqual(ids({group:"intervention",selectedIds:["c"]}).map(g=>g[0]),["operational","nonoperational","youth"]);
 assert.deepEqual(ids({query:"antic zeljko"}),[["operational",["a"]]]);
 assert.deepEqual(ids({query:"zapovjednik"}),[]);
});
test("Ekran prikazuje samo imena, uz skupine i izbor sortiranja",()=>{
 const events=readFileSync("src/pages/Dogadaji.jsx","utf8");
 assert.match(events,/groupedMembers\.map/);assert.match(events,/Najaktivniji \(broj sudjelovanja\)/);
 assert.doesNotMatch(events,/memberParticipantLabel|chip-sub/);
 const members=readFileSync("src/pages/Clanovi.jsx","utf8");assert.match(members,/useState\("name"\)/);assert.match(members,/<select name="uloga"/);
});
