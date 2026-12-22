import test from "node:test";
import assert from "node:assert/strict";
import { vehicleForm, vehiclePayload, vehicleRequiredOk, vehicleDeadlines, vehicleSummary, filterVehicles, vehicleReferences, vehicleRoute, vehicleSpecDisplay, VEHICLE_SPEC_ABSENT } from "../src/pages/vozilaUtils.js";
import { filterEvents } from "../src/pages/dogadajiUtils.js";

test("Stara polja vozila ostaju sačuvana, a nova su neobavezna", () => {
  const original = {tip:"Navalno vozilo",model:"MAN",registracija:"kr 100 aa",status:"Operativno",tehnicki:"2026-03-01",servis:"2026-10-10"};
  const form = vehicleForm(original);
  assert.equal(vehicleRequiredOk(form),true);
  assert.equal(vehicleRequiredOk({...form,registracija:" "}),false);
  assert.deepEqual(vehiclePayload(form,original),{
    ...original,registracija:"KR 100 AA",oznaka:"",godina:"",kilometraza:"",napomena:"",registracijaVrijediDo:"",sljedeciServis:"",kolicinaVode:"",kolicinaPjenila:"",vrstaPumpe:"",
  });
  assert.throws(()=>vehiclePayload({...form,status:""}));
  assert.equal("servis" in vehiclePayload(vehicleForm({...original,servis:"nepoznato"}),{...original,servis:"nepoznato"}),false);
});
test("Rokovi se računaju samo prema jasno označenim datumima isteka", () => {
  const today="2026-12-20";
  const v={tehnicki:"2020-01-01",servis:"2020-01-01",registracijaVrijediDo:"2026-12-20",sljedeciServis:"2027-01-20"};
  const [reg,service]=vehicleDeadlines(v,today);
  assert.equal(reg.title,"Registracija vrijedi do");
  assert.equal(reg.code,"soon");
  assert.equal(reg.days,0);
  assert.equal(service.code,"valid");
  assert.equal(vehicleDeadlines({tehnicki:"2020-01-01",servis:"2020-01-01"},today)[0].code,"missing");
  assert.equal(vehicleDeadlines({sljedeciServis:"2026-12-19"},today)[1].code,"expired");
});
test("Statistike i filtri vozila",()=>{
  const today="2026-12-20";
  const rows=[
    {id:"1",oznaka:"Navalno 1",tip:"Navalno vozilo",model:"MAN",registracija:"KR 001",status:"Operativno",registracijaVrijediDo:"2027-01-19"},
    {id:"2",tip:"Kombi",model:"Renault",registracija:"KR 002",status:"U servisu",sljedeciServis:"2026-12-19"},
    {id:"3",tip:"Autoljestve",model:"Mercedes",registracija:"KR 003",status:"Operativno"},
  ];
  assert.deepEqual(vehicleSummary(rows,today),{total:3,operational:2,unavailable:1,due:2});
  assert.deepEqual(filterVehicles(rows,{health:"unavailable"},today).map(v=>v.id),["2"]);
  assert.deepEqual(filterVehicles(rows,{deadline:"attention",status:"Operativno"},today).map(v=>v.id),["1"]);
  assert.deepEqual(filterVehicles(rows,{search:"man kr 001"},today).map(v=>v.id),["1"]);
});
test("Poveznice koriste ID vozila, a broj zapisa ne zbraja duplikate",()=>{
  const events=[{id:"a",vozila:["v1","v1","v2"]},{id:"b",vozila:["v1"]},{id:"c",vozila:[]}];
  const assets=[{lokacija:"Vozila",voziloId:"v1",status:"U uporabi"},{lokacija:"Vozila",voziloId:"v1",status:"Rashodovano"},{lokacija:"Ured",voziloId:"v1"}];
  assert.deepEqual(vehicleReferences(events,assets).get("v1"),{events:2,assets:2,activeAssets:1});
  assert.deepEqual(filterEvents(events,{vehicleId:"v2"}).map(e=>e.id),["a"]);
  assert.deepEqual(filterEvents(events,{vehicleId:"nepoznato"}),[]);
  assert.equal(vehicleRoute("dvd a","inventura","v/1"),"/app/dvd%20a/inventura?vozilo=v%2F1");
  assert.equal(vehicleRoute("dvd","dogadaji","v1"),"/app/dvd/dogadaji?vozilo=v1");
});

test("Tehnički podaci vozila su neobavezni, ručni unos i izričito Nema ostaju odvojeni",()=>{
 const original={tip:"Navalno vozilo",model:"MAN",registracija:"KR 100 AA",status:"Operativno",kolicinaVode:" 2000 ",kolicinaPjenila:VEHICLE_SPEC_ABSENT,vrstaPumpe:"16/8"};
 const payload=vehiclePayload(vehicleForm(original),original);
 assert.equal(payload.kolicinaVode,"2000");
 assert.equal(payload.kolicinaPjenila,"Nema");
 assert.equal(payload.vrstaPumpe,"16/8");
 assert.equal(vehicleSpecDisplay(undefined),"Nije upisano");
 assert.equal(vehicleSpecDisplay(payload.kolicinaPjenila),"Nema");
 assert.equal(vehicleSpecDisplay(0),"0");
 assert.equal(filterVehicles([payload],{search:"16/8"}).length,1);
});
