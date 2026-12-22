import test from "node:test";
import assert from "node:assert/strict";
import {stepClockPart} from "../src/pages/eventTimeUtils.js";
import {attendanceRange,defaultAttendance,attendancePayload,attendanceDrafts} from "../src/pages/attendanceUtils.js";
import {categoryGroup,eventGroup,filterEvents} from "../src/pages/dogadajiUtils.js";
import {isYouthMember} from "../src/pages/clanoviUtils.js";
import {youthIdsForSave,eventYouthIds,youthSummary} from "../src/pages/youthUtils.js";
import {selectEvents,activityStats,monthSeries} from "../src/pages/insightsUtils.js";
import {mayViewYouth} from "../src/pages/permissionsUtils.js";
import {readFileSync} from "node:fs";
const start="2026-12-20T08:00:00Z",end="2026-12-20T10:00:00Z",now=new Date("2026-12-21T12:00:00Z");
test("Strelice mijenjaju sat ili minutu neovisno i kruže kroz valjani raspon",()=>{
 assert.equal(stepClockPart("23",23,1),"00");assert.equal(stepClockPart("00",23,-1),"23");
 assert.equal(stepClockPart("59",59,1),"00");assert.equal(stepClockPart("00",59,-1),"59");
 assert.equal(stepClockPart("08",23,1),"09");
 const source=readFileSync("src/components/EventDateTimePicker.jsx","utf8");
 assert.match(source,/etp-step-buttons/);assert.doesNotMatch(source,/etp-grid|hours\.map|minutes\.map/);
});
test("Novi događaj popunjava puno trajanje, a manualno ispravljeno ili obrisano vrijeme se ne vraća",()=>{
 const r=defaultAttendance(null,["a","b","c"],start,end);
 assert.equal(r.length,3);assert.equal(r[0].minutes,120);assert.equal(r[0].autoFull,true);
 assert.deepEqual(defaultAttendance(null,["a"],start,null),[{id:"a",autoFull:true}]);
 assert.deepEqual(defaultAttendance(null,["a"],start,end,false),[]);
 let ev={pocetak:start,kraj:end,clanovi:["a","b","c"],clanSudjelovanje:r};
 const drafts=attendanceDrafts(ev);drafts.a={raw:"0:45",dirty:true};drafts.b={raw:"",dirty:true};
 ev={...ev,...attendancePayload(ev,drafts)};
 const changed=defaultAttendance(ev,["a","b","c","d"],start,"2026-12-20T11:00:00Z");
 assert.deepEqual(changed.map(x=>[x.id,x.minutes]),[["a",45],["c",180],["d",180]]);
 assert.equal(changed[0].autoFull,undefined);
 const incomplete={pocetak:start,kraj:"",clanovi:["a"],clanSudjelovanje:defaultAttendance(null,["a"],start,null)};
 assert.equal(defaultAttendance(incomplete,["a"],start,end)[0].minutes,120);
 assert.deepEqual(defaultAttendance({...incomplete,clanSudjelovanje:[]},["a"],start,end),[]);
});
test("Izričita oznaka intervencije i podmlatka ima prednost nad starim nazivom, a katalog razvrstava stare kategorije",()=>{
 const cats=[{id:"old",naziv:"Intervencije"},{id:"kids",naziv:"Vježbe podmlatka"},{id:"new",naziv:"Požari",vrstaDogadaja:"intervention"}];
 assert.equal(categoryGroup(cats[0]),"intervention");assert.equal(categoryGroup(cats[1]),"youth");assert.equal(categoryGroup(cats[2]),"intervention");
 const events=[{id:"1",pocetak:start,kraj:end,aktivnostKategorijaId:"old"},{id:"2",pocetak:start,kraj:end,vrstaDogadaja:"activity",tip:"Vježba intervencije"},{id:"3",pocetak:start,kraj:end,vrstaDogadaja:"youth"},{id:"4",pocetak:start,kraj:end,vrstaDogadaja:"intervention",tip:"Izlazak"}];
 assert.equal(eventGroup(events[1],cats),"training");
 assert.deepEqual(filterEvents(events,{group:"intervention"},{categories:cats}).map(e=>e.id),["1","4"]);
 const selected=selectEvents(events,{},cats,[],now).selected;
 const stats=activityStats(selected).totals;
 assert.equal(stats.events,4);assert.equal(stats.intervention,2);assert.equal(stats.training,1);assert.equal(stats.youth,1);
 assert.equal(monthSeries(selected)[0].youth,1);
 assert.equal(selectEvents(events,{},cats,[],now,"youth").selected.length,1);
});
test("Podmladak se čita iz članstva, voditelj se ne zbraja, a raniji podmladak ostaje u povijesti",()=>{
 const members=[{id:"p",ime:"Mia",uloga:"Član podmlatka"},{id:"m",ime:"Ema",uloga:"Vatrogasna mladež"},{id:"v",ime:"Voditelj",uloga:"Operativni član"},{id:"old",ime:"Raniji",uloga:"Operativni član"}];
 assert.equal(isYouthMember(members[0]),true);assert.equal(isYouthMember(members[1]),true);assert.equal(isYouthMember(members[2]),false);
 const ids=youthIdsForSave(["p","m","v","old"],members,{clanoviPodmlatka:["old"]});
 assert.deepEqual(ids,["p","m","old"]);
 const event={vrstaDogadaja:"youth",pocetak:start,kraj:end,clanovi:["p","m","v","old"],clanoviPodmlatka:ids,clanSudjelovanje:[{id:"p",minutes:60},{id:"v",minutes:120},{id:"old",minutes:40}]};
 assert.deepEqual(eventYouthIds(event,members),["p","m","old"]);
 const {totals,people}=youthSummary([event],members);
 assert.equal(totals.currentMembers,2);assert.equal(totals.activities,1);assert.equal(totals.participations,3);assert.equal(totals.minutes,100);assert.equal(totals.withoutTime,1);
 assert.equal(people.some(p=>p.id==="v"),false);assert.equal(people.find(p=>p.id==="old").current,false);
});
test("Kartica podmlatka ne stvara nove ovlasti za čitanje članova i događaja",()=>{
 const session=permissions=>({active:true,role:"member",permissions});
 assert.equal(mayViewYouth(session({clanovi:1})),false);
 assert.equal(mayViewYouth(session({dogadaji:3})),false);
 assert.equal(mayViewYouth(session({clanovi:1,dogadaji:1})),false);
 assert.equal(mayViewYouth(session({podmladak:1})),false);
 assert.equal(mayViewYouth(session({clanovi:1,dogadaji:1,podmladak:1})),true);
});
test("Sklopivi filtri ugrađeni su u sve tri tražene stranice",()=>{
 for(const page of ["Dogadaji","Clanovi","Vozila"])assert.match(readFileSync("src/pages/"+page+".jsx","utf8"),/<FilterDisclosure active=/);
 assert.match(readFileSync("src/components/FilterDisclosure.jsx","utf8"),/useState\(false\)/);
});
