import test from "node:test";
import assert from "node:assert/strict";
import {yearRange,selectEvents,activityStats,monthSeries,deadlineRows,deadlineCounts,currentLoans,controlRows,controlSummary,meetingPayload,orgRoute} from "../src/pages/insightsUtils.js";
const now=new Date(2026,11,20,12),period=yearRange(2026);
const members=[{id:"c",ime:"Ana",prezime:"Anić",lijecnicki:"2026-12-19"},{id:"d",ime:"Ivan",lijecnicki:"2027-01-19"},{id:"e",ime:"Treći"}];
const vehicles=[{id:"v",model:"MAN",status:"Operativno",registracijaVrijediDo:"2027-01-20",sljedeciServis:"2026-12-20"},{id:"x",status:"Izvan uporabe"}];
const categories=[{id:"i",naziv:"Intervencije"},{id:"t",naziv:"Vježbe"}];
const events=[{id:"1",pocetak:"2026-12-12T10:00:00",kraj:"2026-12-12T12:00:00",aktivnostKategorijaId:"i",clanovi:["c","d","c"],clanSudjelovanje:[{id:"c",minutes:60},{id:"c",minutes:75}],vozila:["v","v"]},{id:"2",pocetak:"2026-11-02T10:00:00",aktivnostKategorijaId:"t",clanovi:["c"]},{id:"future",pocetak:"2026-12-22T10:00:00",tip:"Intervencija"},{id:"old",pocetak:"2025-01-01"},{id:"missing"}];
test("Realizirane aktivnosti, kategorije, budući i neispravni datumi",()=>{
 const r=selectEvents(events,period,categories,[],now);
 assert.deepEqual(r.selected.map(v=>v.id),["1","2"]);assert.equal(r.future.length,1);assert.equal(r.undated,1);
 assert.equal(selectEvents(events,period,categories,[],now,"intervention").selected.length,1);
 assert.equal(selectEvents(events,{from:"2026-12-31",to:"2026-01-01"},categories,[],now).selected.length,0);
});
test("Sati članova nisu procijenjeni: deduplikacija i broj nedostajućih vremena",()=>{
 const {selected}=selectEvents(events,period,categories,[],now),s=activityStats(selected,members,vehicles);
 assert.equal(s.totals.events,2);assert.equal(s.totals.intervention,1);assert.equal(s.totals.training,1);assert.equal(s.totals.memberMinutes,75);assert.equal(s.totals.participations,3);assert.equal(s.totals.withoutTime,2);assert.equal(s.totals.withoutDuration,1);
 assert.equal(s.vehicles.find(v=>v.id==="v").events,1);assert.equal(s.vehicles.find(v=>v.id==="v").eventMinutes,120);
 const months=monthSeries(selected,period);assert.equal(months.length,12);assert.equal(months[0].total,0);assert.equal(months[10].training,1);assert.equal(months[11].intervention,1);
});
test("Rokovi: 30 dana, isteklo, danas, bez datuma i vozila izvan uporabe",()=>{
 const rows=deadlineRows(members,[{id:"a",naziv:"Boca",vrijediDoYMD:"2026-12-20"}],vehicles,now);
 assert.deepEqual(deadlineCounts(rows),{expired:1,soon:3,missing:1,valid:1});
 assert.deepEqual(rows[0].link,{path:"clanovi",params:{clan:"c"}});
 assert.equal(rows.find(r=>r.group==="atest").link.params.atest,"a");
 assert.equal(orgRoute("test DVD","vozila",{vozilo:"v/x"}),"/app/test%20DVD/vozila?vozilo=v%2Fx");
});
test("Aktivna zaduženja, inventar, ručne zalihe i povrati",()=>{
 const assets=[{id:"a",inv:"A001",naziv:"Mlaznica",jedinica:"kom"}],stock=[{id:"s",inv:"P001",naziv:"Pjenilo",jedinica:"l"}];
 const r=currentLoans([{id:"1",inventarId:"a",clanId:"c",kolicina:2},{id:"2",artikalId:"s",voziloId:"v",kolicina:4.5},{id:"3",inventarId:"a",razduzenoDatum:"2026-12-15"}],stock,assets,members,vehicles);
 assert.equal(r.length,2);assert.equal(r.find(x=>x.id==="1").target,"Ana Anić");assert.equal(r.find(x=>x.id==="2").jedinica,"l");assert.equal(r.find(x=>x.id==="2").target,"MAN");
});
test("Kontrolna knjiga: oprema, interval i stvarno dodano gorivo",()=>{
 const r=controlRows([{id:"b",inventarId:"a",unosi:[{id:"n",datumYMD:"2026-11-01",vrijemeOd:"10:00",vrijemeDo:"10:15",dodanoGorivo:"1,5",clanId:"c",voziloId:"v"},{id:"s",datumYMD:"2025-11-01"}]}],[{id:"a",inv:"MP001",naziv:"Pila"}],members,vehicles,period);
 assert.equal(r[0].inv,"MP001");assert.equal(r[0].clan,"Ana Anić");assert.deepEqual(controlSummary(r),{entries:1,minutes:15,fuel:1.5});
});
test("Zapisnik zadržava stara polja i nedostupne članove",()=>{
 const form={datumYMD:"2026-12-20",naslov:" Sjednica ",predsjedava:"Ana",zapisnicar:"Ivan",prisutniIds:["c","old","c"],dnevniRed:"1. Rad",zakljucci:"Prihvaćeno",mjesto:"Dom"};
 const p=meetingPayload(form,members,"dvd",{prisutniNazivi:{old:"Stari član"}});
 assert.equal(p.naslov,"Sjednica");assert.equal(p.zakljucci,"Prihvaćeno");assert.deepEqual(p.prisutniIds,["c","old"]);assert.equal(p.prisutniNazivi.old,"Stari član");assert.equal(p.orgId,"dvd");assert.throws(()=>meetingPayload({...form,naslov:""},members,"dvd"));
});
