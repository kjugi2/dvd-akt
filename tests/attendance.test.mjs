import test from "node:test";
import assert from "node:assert/strict";
import {attendanceDrafts,attendancePayload,attendanceProgress,attendanceRecords,attendanceRange,attendanceVersion,formatAttendanceMinutes} from "../src/pages/attendanceUtils.js";
import {activityStats} from "../src/pages/insightsUtils.js";
import {memberMinutes,memberIds} from "../src/pages/dogadajiUtils.js";
import {parseLocalDateTime,clockText,setClock} from "../src/pages/eventTimeUtils.js";
import {localDateTime} from "../src/pages/operativaUtils.js";
import {readFileSync} from "node:fs";

const event={id:"e",naziv:"Vježba",pocetak:"2026-12-19T18:00:00Z",kraj:"2026-12-19T20:00:00Z",clanovi:["a","b","c","d"],clanSudjelovanje:[{id:"a",minutes:70,legacy:"sačuvaj"},{id:"b",minutes:0}]};
test("Različito trajanje svakog člana i zbroj u statistici; prazno nije nula",()=>{
  const drafts=attendanceDrafts(event);
  assert.equal(drafts.a.raw,"1:10");
  assert.equal(drafts.b.raw,"0:00");
  assert.equal(drafts.c.raw,"");
  drafts.c={raw:"1:47",dirty:true};
  const patch=attendancePayload(event,drafts);
  assert.deepEqual(patch.clanovi,event.clanovi);
  assert.deepEqual(patch.clanSudjelovanje,[{id:"a",minutes:70,legacy:"sačuvaj"},{id:"b",minutes:0},{id:"c",minutes:107}]);
  const saved={...event,...patch};
  assert.deepEqual(attendanceProgress(saved),{total:4,recorded:3,missing:1,minutes:177});
  assert.equal(memberMinutes(saved),177);
  const stats=activityStats([saved]);
  assert.equal(stats.totals.memberMinutes,177);
  assert.equal(stats.people.find(x=>x.id==="a").minutes,70);
  assert.equal(stats.people.find(x=>x.id==="b").withoutTime,0);
  assert.equal(stats.people.find(x=>x.id==="d").withoutTime,1);
});
test("Dolazak/odlazak preko ponoći, precizan raspon i dulje od 24 sata",()=>{
  const r=attendanceRange("2026-12-19T23:47:00Z","2026-12-20T01:13:00Z");
  assert.equal(r.minutes,86);
  assert.equal(attendanceRange("2026-12-20T01:00:00Z","2026-12-19T23:00:00Z"),null);
  const drafts=attendanceDrafts(event);
  drafts.d={raw:"1:26",range:r,dirty:true};
  const patch=attendancePayload(event,drafts);
  assert.deepEqual(patch.clanSudjelovanje.at(-1),{id:"d",...r});
  const loaded=attendanceDrafts({...event,...patch});
  assert.deepEqual(loaded.d.range,r);
  loaded.d={...loaded.d,raw:"27:01",range:null,dirty:true};
  assert.deepEqual(attendancePayload(event,loaded).clanSudjelovanje.at(-1),{id:"d",minutes:1621});
  assert.equal(formatAttendanceMinutes(1621),"27:01");
  drafts.d.raw="99:99";
  assert.throws(()=>attendancePayload(event,drafts),/Neispravno trajanje/);
});
test("Brisanje vremena ne briše člana, uključujući starije zapise i duplikate",()=>{
  const old={...event,clanovi:["a","b"],clanSudjelovanje:[{id:"a",minutes:10},{id:"a",minutes:20},{id:"c",minutes:30}]};
  const drafts=attendanceDrafts(old);
  assert.deepEqual(attendanceProgress(old),{total:3,recorded:2,missing:1,minutes:50});
  assert.equal(memberMinutes(old),50);
  drafts.c={...drafts.c,raw:"",range:null,dirty:true};
  const saved={...old,...attendancePayload(old,drafts)};
  assert.deepEqual(memberIds(saved),["a","b","c"]);
  assert.equal(attendanceRecords(saved).has("c"),false);
});
test("Promjene u članstvu, trajanju ili satima događaja se prepoznaju prije spremanja",()=>{
  const v=attendanceVersion(event);
  assert.equal(v,attendanceVersion({...event,clanovi:[...event.clanovi].reverse(),naziv:"Uređen naziv"}));
  assert.notEqual(v,attendanceVersion({...event,clanovi:[...event.clanovi,"e"]}));
  assert.notEqual(v,attendanceVersion({...event,clanSudjelovanje:[{id:"a",minutes:71}]}));
  assert.notEqual(v,attendanceVersion({...event,kraj:"2026-12-19T22:00:00Z"}));
  // Noviji podaci iz baze koji nisu dio same evidencije ostaju sačuvani.
  const newer={...event,clanSudjelovanje:[{...event.clanSudjelovanje[0],legacy:"novo"},event.clanSudjelovanje[1]]};
  assert.equal(attendancePayload(newer,attendanceDrafts(event)).clanSudjelovanje[0].legacy,"novo");
});
test("Lokalni datum i sat vozila ostaju isti format bez UTC konverzije",()=>{
  const parsed=parseLocalDateTime("2026-12-20T13:47");
  assert.equal(clockText(parsed),"13:47");
  assert.equal(localDateTime(parsed),"2026-12-20T13:47");
  assert.equal(localDateTime(setClock(parsed,"14","53")),"2026-12-20T14:53");
  assert.equal(parseLocalDateTime("2026-02-31T14:00"),null);
  assert.equal(parseLocalDateTime("2026-12-20T24:00"),null);
});
test("Sve stranice sa stvarnim odabirom sata koriste zajedničku komponentu",()=>{
  for(const file of ["src/pages/Dogadaji.jsx","src/components/AttendanceEditor.jsx","src/pages/KontrolnaKnjiga.jsx","src/components/OperationalUI.jsx"]){
    const src=readFileSync(file,"utf8");
    assert.match(src,/EventDateTimePicker/);
    assert.doesNotMatch(src,/type=["'](?:time|datetime-local)["']|showTimeSelect/);
  }
  assert.match(readFileSync("src/pages/Pocetna.jsx","utf8"),/vrijeme:1/);
});
