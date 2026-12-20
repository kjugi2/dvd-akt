import test from "node:test";
import assert from "node:assert/strict";
import {
  matchInventory,matchByNumber,normalizeInv,equipmentSnapshot,displayedControl,sameAsset,
  controlEntry,controlStats,durationMinutes,equipmentCatalog,prepareManualStock,
  prepareLoans,loanTarget,loanDisplay,reservedByKey,activeLoan,loanQuantity,stockRows,
  BOOK_LOCK_ID,
} from "../src/pages/evidencijaUtils.js";

const assets=[{id:"MP001",inv:"MP001",naziv:"Motorna pila",kategorija:"Motorne pile",kolicina:2,jedinica:"kom",lokacija:"Vozila",voziloId:"v1",podlokacija:"D1",status:"U uporabi"}];
const members=[{id:"c1",ime:"Ana",prezime:"Horvat"},{id:"c2",ime:"Ana",prezime:"Horvat"}];
const vehicles=[{id:"v1",model:"MAN",registracija:"KR 100 AA"}];
const manual={id:"m1",inv:"RU001",naziv:"Kaciga",ukupno:3,jedinica:"kom"};
const stocks=[manual];
const base={target:"member",clanId:"c2",voziloId:"",datumYMD:"2026-12-20"};
const makeForm=(rows,rest={})=>({...base,...rest,rows});
const r=(source,itemId,kolicina=1)=>({source,itemId,kolicina});

test("Inventarni broj se uspoređuje neovisno o velikim slovima i razmacima",()=>{
  assert.equal(normalizeInv(" mp 001 "),"MP001");
  assert.equal(matchInventory(assets,"mp 001").id,"MP001");
  assert.equal(matchByNumber(stocks,"ru001").id,"m1");
  assert.equal(matchByNumber(stocks,"ru001","m1"),undefined);
  assert.throws(()=>equipmentSnapshot({source:"manual",inv:"mp001",naziv:"Pila",kategorija:"Pumpe"},assets,vehicles),/postoji u inventuri/);
  assert.throws(()=>equipmentSnapshot({source:"manual",naziv:"Pila",kategorija:"Pumpe"},assets,vehicles),/inventarni broj/);
});

test("Kontrolna knjiga povezuje inventuru bez kopiranja ili izmjene stvarne imovine",()=>{
  const entry=equipmentSnapshot({source:"inventory",inventarId:"MP001"},assets,vehicles);
  assert.equal(entry.inventarId,"MP001");assert.equal(entry.inv,"MP001");assert.equal(entry.voziloId,"v1");assert.match(entry.lokacija,/MAN/);
  assert.equal(sameAsset(entry,"","mp001"),true);
  assert.equal(displayedControl(entry,[{...assets[0],naziv:"Novi naziv"}],vehicles).naziv,"Novi naziv");
  assert.equal(displayedControl({inv:"RU001",naziv:"Staro"},assets,vehicles,stocks).skladisteId,"m1");
});

test("Upis rada koristi ID člana, datum, vozilo i čuva stari tekstualni zapis",()=>{
  const entry=controlEntry({naziv:"Probni rad",datumYMD:"2026-12-20",vrijemeOd:"10:00",vrijemeDo:"10:25",clanId:"c2",voziloId:"v1",dodanoGorivo:"0,5"},members,vehicles);
  assert.equal(entry.clanId,"c2");assert.equal(entry.korisnik,"Ana Horvat");assert.equal(entry.voziloId,"v1");
  assert.equal(entry.trajanje,"0 h 25 min");assert.equal(entry.dodanoGorivo,"0.5");
  assert.deepEqual(controlStats([{unosi:[entry]}]),{equipment:1,entries:1,minutes:25,fuel:.5});
  const old=controlEntry({naziv:"Vježba",datumYMD:"2026-12-20",clanId:""},members,vehicles,{korisnik:"Stari korisnik",id:"e1"});
  assert.equal(old.korisnik,"Stari korisnik");
  assert.equal(durationMinutes("12:00","10:00"),null);
});

test("Obavezni ručni broj, bez ponavljanja inventure ili postojeće zalihe",()=>{
  assert.throws(()=>prepareManualStock({inv:"MP001",naziv:"Pila",ukupno:1},assets,stocks,[]),/postoji u inventuri/);
  assert.throws(()=>prepareManualStock({inv:"RU001",naziv:"Kaciga",ukupno:1},assets,stocks,[]),/već postoji/);
  assert.throws(()=>prepareManualStock({inv:"",naziv:"Kaciga",ukupno:1},assets,stocks,[]),/inventarni broj/);
  assert.deepEqual(prepareManualStock({inv:" ru002 ",naziv:"Uže",ukupno:"2",jedinica:"kom"},assets,stocks,[]),{inv:"RU002",naziv:"Uže",ukupno:2,jedinica:"kom"});
  assert.equal(stockRows([{id:BOOK_LOCK_ID,bookGuard:true},manual]).length,1);
});

test("Raspoloživa količina obuhvaća količine, stara zaduženja i povrate",()=>{
  const loans=[{id:"a",inventarId:"MP001",kolicina:1},{id:"b",artikalId:"m1"},{id:"c",artikalId:"m1",kolicina:2,razduzenoDatum:"2026-12-20"}];
  const catalog=equipmentCatalog(assets,stocks,loans);
  assert.equal(catalog.find(c=>c.id==="MP001").available,1);
  assert.equal(catalog.find(c=>c.id==="m1").available,2);
  assert.equal(loanQuantity(loans[1]),1);
  assert.equal(activeLoan(loans[2]),false);
  assert.equal(equipmentCatalog(assets,stocks,loans,"a")[0].available,2);
  assert.equal(loanDisplay(loans[1],stocks,assets).inv,"RU001");
});

test("Manualna oprema koja se naknadno nađe u inventuri nema drugu raspoloživu zalihu",()=>{
  const duplicated={id:"old",inv:"mp001",naziv:"Pila",ukupno:2,jedinica:"kom"};
  const oldLoan={id:"loan",artikalId:"old",kolicina:1};
  const catalog=equipmentCatalog(assets,[duplicated],[oldLoan]);
  assert.equal(catalog[0].available,1);
  assert.equal(catalog[1].selectable,false);
  assert.equal(catalog[1].linked.id,"MP001");
  assert.equal(reservedByKey([oldLoan],[duplicated],assets).get("inv:MP001"),1);
});

test("Masovno zaduživanje može kombinirati oba izvora i ne prelazi zalihu",()=>{
  const catalog=equipmentCatalog(assets,stocks,[]);
  const payloads=prepareLoans(makeForm([r("inventory","MP001",2),r("manual","m1",1)]),catalog,members,vehicles);
  assert.equal(payloads[0].inventarId,"MP001");assert.equal(payloads[0].artikalId,"");assert.equal(payloads[1].artikalId,"m1");
  assert.equal(payloads[0].clanId,"c2");assert.equal(payloads[0].clanNaziv,"Ana Horvat");
  assert.throws(()=>prepareLoans(makeForm([r("inventory","MP001",1),r("inventory","MP001",2)]),catalog,members,vehicles),/Nema dovoljno/);
  const payload=prepareLoans(makeForm([r("inventory","MP001")],{target:"vehicle",voziloId:"v1"}),catalog,members,vehicles)[0];
  assert.equal(payload.voziloId,"v1");assert.equal(payload.clanId,"");assert.match(loanTarget(payload,members,vehicles),/MAN/);
  assert.throws(()=>prepareLoans(makeForm([r("inventory","MP001",1.5)]),catalog,members,vehicles),/valjanu količinu/);
});

test("Rashodovana i izvanjski zadužena oprema ne može se ponovno zadužiti",()=>{
  for(const status of ["Rashodovano","Izvan uporabe","Na servisu","Zaduženo"]){
    const c=equipmentCatalog([{...assets[0],status}],[],[]);
    assert.equal(c[0].selectable,false);
    assert.throws(()=>prepareLoans(makeForm([r("inventory","MP001")]),c,members,vehicles));
  }
});
