import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {HOME_COLLECTIONS,HOME_SHORTCUTS,homeNotices} from "../src/pages/homeUtils.js";
import {orgRoute} from "../src/pages/insightsUtils.js";
import {MODULES} from "../src/pages/permissionsUtils.js";

const now=new Date(2026,11,20,12);
const ready=Object.fromEntries(HOME_COLLECTIONS.map(k=>[k,true]));
const byId=groups=>Object.fromEntries(groups.map(g=>[g.id,g]));
test("Rokovi: stvarno istekli i oni u 30 dana, ne važeći niti neupisani",()=>{
  const data={clanovi:[{id:"a",ime:"A",lijecnicki:"2026-12-19"},{id:"b",ime:"B",lijecnicki:"2027-01-19"},{id:"c",ime:"C",lijecnicki:"2027-01-20"},{id:"d",ime:"D"}],
    atesti:[{id:"atest",naziv:"Boca",vrijediDoYMD:"2026-12-20"}]};
  const g=byId(homeNotices("dvd",data,ready,now));
  assert.equal(g.medical.count,2);assert.equal(g.medical.tone,"expired");
  assert.match(g.medical.summary,/1 isteklo · 1 istječe/);
  assert.equal(g.medical.rows[0].to,"/app/dvd/clanovi?clan=a");
  assert.equal(g.atest.count,1);assert.equal(g.atest.tone,"soon");
  assert.equal(g.atest.rows[0].to,"/app/dvd/atesti?atest=atest");
});
test("Nedostupni podaci se ne prikazuju kao nula, neovisni rokovi ostaju vidljivi",()=>{
  const g=byId(homeNotices("dvd",{atesti:[{id:"a",vrijediDoYMD:"2026-12-20"}]},{atesti:true},now));
  assert.equal(g.medical.ready,false);assert.equal(g.medical.count,null);assert.deepEqual(g.medical.rows,[]);
  assert.equal(g.loans.count,null);assert.equal(g.operations.count,null);assert.equal(g.atest.count,1);
});
test("Aktivne privremene posudbe, preostala količina, prekoračeni rok i izravan povrat",()=>{
  const data={inventar:[{id:"a",inv:"MP001",naziv:"Pila"}],clanovi:[{id:"c",ime:"Ana"}],
    posudbe:[{id:"open",inventarId:"a",clanId:"c",kolicina:1,planiraniPovrat:"2026-12-19"},{id:"closed",inventarId:"a",razduzenoDatum:"2026-12-10"}],
    zaduzenja:[{id:"assigned",inventarId:"a"}]};
  const g=byId(homeNotices("dvd",data,ready,now)).loans;
  assert.equal(g.count,1);assert.equal(g.tone,"expired");assert.match(g.summary,/MP001.*Rok povrata prošao/);
  assert.match(g.rows[0].detail,/Ana/);assert.equal(g.rows[0].action,"/app/dvd/posudbe?povrat=open");
  assert.equal(g.rows[0].to,"/app/dvd/posudbe?oprema=a");
});
test("Otvoreni kvarovi bez dupliranja inventarskog broja i zaseban izlazak vozila",()=>{
  const fault={id:"f",opis:"Ne radi",stanje:"Neispravno"};
  const data={inventar:[{id:"a",inv:"MP001",naziv:"Pila",stanje:"Neispravno",operativniKvarovi:[fault]}],
    kontrolnaKnjiga:[{id:"b",inv:"MP001",naziv:"Pila",operativniKvarovi:[fault]}],
    vozila:[{id:"v",model:"MAN",status:"U servisu",operativniKvarovi:[fault],operativniIzlasci:[{id:"t",izlazak:"2026-12-20T09:00",svrha:"Vježba"}]},
      {id:"returned",status:"Operativno",operativniIzlasci:[{id:"f",povratak:"2026-12-20T10:00"}]}]};
  const g=byId(homeNotices("dvd",data,ready,now)).operations;
  assert.equal(g.count,3);assert.equal(g.rows.filter(r=>r.id.startsWith("equipment:")).length,1);
  assert.ok(g.rows.some(r=>r.action?.includes("operativa=faultEnd")));
  assert.ok(g.rows.some(r=>r.action?.includes("operativa=tripEnd")));
});
test("Četiri prečaca ostaju povezani s postojećim obrascima",()=>{
  assert.deepEqual(HOME_SHORTCUTS.map(a=>orgRoute("dvd",a.path,a.params)),[
    "/app/dvd/posudbe?novi=1","/app/dvd/vozila?operativa=tripStart","/app/dvd/inventura?operativa=faultStart","/app/dvd/vozila?operativa=faultStart"
  ]);
});
test("Događaji su prvi, najviše tri zapisa, obavijesti se proširuju, stara operativna ploča je uklonjena",()=>{
  const source=readFileSync("src/pages/Pocetna.jsx","utf8");
  assert.match(source,/recent\.slice\(0,3\)/);
  assert.ok(source.indexOf('title="Događaji"')<source.indexOf('className="home-shortcuts"'));
  assert.ok(source.indexOf('className="home-shortcuts"')<source.indexOf('title="Obavijesti"'));
  assert.match(source,/<details className="home-notice-group"/);
  assert.doesNotMatch(source,/OperationalOverview|MonthChart|home-directory/);
});
test("Svaki modul ima ikonu, a navigacija zadržava postojeće kontrole pristupa",()=>{
  const icons=readFileSync("src/components/FireTrackIcon.jsx","utf8");
  const sidebar=readFileSync("src/components/Sidebar.jsx","utf8");
  const map=icons.split("MODULE_ICONS=Object.freeze({")[1].split("});")[0];
  for(const [key] of MODULES)assert.match(map,new RegExp("\\b"+key+':"'));
  assert.match(sidebar,/MODULE_ICONS\[key\],key,child/);
  assert.match(sidebar,/adminItems\.map\(m=>link\(base\+m\.path,m\.label,m\.icon,m\.key,true\)\)/);
  assert.match(sidebar,/className=\{linkClass\(child\)\}><FireTrackIcon name=\{icon\}\/>/);
  assert.match(sidebar,/mayView\(session,key\)/);
  assert.match(sidebar,/mayViewYouth\(session\)/);
  assert.match(sidebar,/role==="admin"/);
  assert.match(sidebar,/onClose\?\.\(\)/);
});
test("Sljedeći termini i zadnji događaji koriste zajednički red s četiri imenovana polja; na mobitelu termin ima datum ispod naziva",()=>{
  const home=readFileSync("src/pages/Pocetna.jsx","utf8");
  const row=readFileSync("src/components/HomeEventRow.jsx","utf8");
  const css=readFileSync("src/pages/Pocetna.css","utf8");
  assert.match(home,/recent\.slice\(0,3\)\.map\(e=><HomeEventRow/);
  assert.match(home,/upcoming\.map\(r=><HomeEventRow key=\{r\.id\} calendar/);
  assert.match(home,/termin:r\.id,datum:r\.start\.slice\(0,10\)/);
  assert.match(row,/home-event-leading[\s\S]*home-event-copy[\s\S]*<time dateTime=\{date\}>[\s\S]*home-event-chevron/);
  assert.match(css,/grid-template-areas:"leading copy date chevron"/);
  assert.match(css,/grid-template-areas:"leading copy chevron" "leading date chevron"/);
  for(const area of ["leading","copy","date","chevron"])assert.match(css,new RegExp("grid-area:"+area));
});
