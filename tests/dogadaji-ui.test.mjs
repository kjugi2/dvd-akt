import test from "node:test";
import assert from "node:assert/strict";
import {
  foldText, categoryOptions, filterEvents, eventSummary, memberIds, eventDuration,
  parseMemberTime, activityTone,
} from "../src/pages/dogadajiUtils.js";

const categories = [{id:"i",naziv:"Intervencije"},{id:"v",naziv:"Vježbe"}];
const events = [
  {id:"a",naziv:"Gašenje požara",aktivnostKategorijaId:"i",aktivnostKategorijaNaziv:"Intervencije",pocetak:"2026-12-01T10:00:00",kraj:"2026-12-01T11:30:00",lokacija:"Škaričevo",clanovi:["c1",{id:"c2"}],clanSudjelovanje:[{id:"c2",minutes:90},{id:"c3",minutes:60}],vozila:["v1"]},
  {id:"b",naziv:"Vježba",aktivnostKategorijaId:"v",pocetak:"2025-06-02T10:00:00",lokacija:"Petrovsko",clanovi:["c1"]},
  {id:"c",naziv:"Bez datuma",aktivnostKategorijaNaziv:"Stara kategorija"},
];
test("Pretraga zanemaruje dijakritike i pronalazi povezane članove i vozila",()=>{
  assert.equal(foldText("Đurđevac Član"),"durdevac clan");
  const lookups={members:new Map([["c2","Karlo Jugec"]]),vehicles:new Map([["v1","MAN 12.232"]]),categories};
  assert.deepEqual(filterEvents(events,{query:"skaricevo karlo man"},lookups).map(e=>e.id),["a"]);
});
test("Godina, mjesec, kategorija i redoslijed ne mijenjaju izvorni popis",()=>{
  assert.deepEqual(filterEvents(events,{year:"2026",month:"12",category:"id:i"}).map(e=>e.id),["a"]);
  assert.deepEqual(filterEvents(events,{sort:"oldest"}).map(e=>e.id),["b","a","c"]);
  assert.deepEqual(events.map(e=>e.id),["a","b","c"]);
  assert.ok(categoryOptions(events,categories).some(x=>x.value==="name:Stara kategorija"));
});
test("Sudjelovanja bez duplikata; zbroj vremena dolazi iz zabilježenih minuta",()=>{
  assert.deepEqual(memberIds(events[0]),["c1","c2","c3"]);
  assert.deepEqual(eventSummary(events),{events:3,members:4,minutes:90,memberMinutes:150});
  assert.equal(eventDuration({pocetak:"2026-01-02",kraj:"2026-01-01"}),0);
  assert.equal(activityTone(events[0]),"red");
});
test("Vrijeme članova prihvaća minute i hh:mm, a odbija nevaljane vrijednosti",()=>{
  for(const [input,expected] of [["1:30",90],["90",90],["",0],["0:00",0],["25:15",1515],["1:75",null],["-2",null],["1:3",null],["abc",null]]) assert.equal(parseMemberTime(input),expected);
});
