import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {defaultInterventionNodes,interventionSelection,manualInterventionAllowed,interventionPath} from "../src/pages/interventionCatalog.js";
import {normalizeInterventionDetails,interventionDetailRows} from "../src/pages/interventionDetails.js";
import {validatePhotos} from "../src/services/interventionPhotos.js";
import {createInterventionReport} from "../src/services/interventionReport.js";
test("Ostale intervencije dopuštaju ručni naziv bez izmišljene podvrste",()=>{
 const nodes=defaultInterventionNodes();
 assert.ok(manualInterventionAllowed("int_ostale",""));
 assert.ok(manualInterventionAllowed("int_tehnicke","int_tehnicke_ostalo"));
 assert.ok(manualInterventionAllowed("int_pozar","int_pozar_ostalo"));
 assert.throws(()=>interventionSelection(nodes,["int_ostale","",""]));
 assert.deepEqual(interventionSelection(nodes,["int_ostale","",""],null,"Pomoć"),["Ostale intervencije","",""]);
 assert.equal(interventionPath({vrstaDogadaja:"intervention",aktivnostKategorijaNaziv:"Ostale intervencije",intervencijaRucniNaziv:"Pomoć"}),"Ostale intervencije › Pomoć");
});
test("Količine razlikuju prazno od nule, prihvaćaju decimalni zarez",()=>{
 const data=normalizeInterventionDetails({vodaL:"0",pjeniloL:"1,25",prahKg:"",drugePostrojbe:" DVD X "});
 assert.equal(data.vodaL,0);assert.equal(data.pjeniloL,1.25);assert.equal(data.prahKg,null);assert.equal(data.drugePostrojbe,"DVD X");
 assert.deepEqual(interventionDetailRows(data).slice(0,3).map(row=>row[1]),["0 l","1,25 l","Nije evidentirano"]);
 assert.throws(()=>normalizeInterventionDetails({vodaL:"-1"}));
 assert.throws(()=>normalizeInterventionDetails({vodaL:"1e9"}));
});
test("Fotografije ograničene brojem, veličinom i dopuštenim formatom",()=>{
 const photo={id:"p",name:"test.jpg",width:20,height:30,dataUrl:"data:image/jpeg;base64,AAAA"};
 assert.deepEqual(validatePhotos([photo]),[photo]);
 assert.throws(()=>validatePhotos([photo,photo]));
 assert.throws(()=>validatePhotos([{...photo,dataUrl:"data:text/html;base64,AAAA"}]));
 assert.throws(()=>validatePhotos([{...photo,dataUrl:"data:image/jpeg;base64,"+"A".repeat(180000)}]));
});
test("PDF koristi hrvatski font, više stranica i sačuvane pojedinačne podatke",()=>{
 const clanovi=Array.from({length:60},(_,i)=>({id:String(i),ime:"Čedomir",prezime:"Šćepanović "+i,uloga:"Član"}));
 const event={id:"test",naziv:"Požar – ČĆŽŠĐ",vrstaDogadaja:"intervention",aktivnostKategorijaNaziv:"Požarne intervencije",lokacija:"Šuma",opis:"Opis tijeka žurnih službi. ".repeat(1200),clanovi:clanovi.map(c=>c.id),clanSudjelovanje:[{id:"0",minutes:30}],intervencijaDetalji:{vodaL:200,prahKg:0}};
 const pdf=createInterventionReport({event,clanovi,orgName:"DVD Petrovsko"});
 assert.ok(pdf.getNumberOfPages()>3);assert.ok(pdf.output("arraybuffer").byteLength>10000);
 assert.throws(()=>createInterventionReport({event:{...event,intervencijaFotoCount:1}}));
});

test("PDF uključuje stvarnu JPEG fotografiju u zasebnom prilogu",()=>{
 const photo={id:"p",name:"Prilog.jpg",width:16,height:12,dataUrl:"data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAMABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDjqKKK8s+6P//Z"};
 const report=createInterventionReport({event:{id:"x",naziv:"Izvid",intervencijaFotoCount:1},photos:[photo]});
 assert.ok(report.getNumberOfPages()>=2);assert.match(report.output(),/\/Subtype \/Image/);
 const logoOnly=createInterventionReport({event:{id:"logo",naziv:"Izvid"},logo:photo,orgName:"DVD Petrovsko"});
 assert.match(logoOnly.output(),/\/Subtype \/Image/);
 assert.throws(()=>createInterventionReport({event:{id:"logo",naziv:"Izvid"},logo:{...photo,dataUrl:"data:text/html;base64,AAAA"}}));
});

test("Novi PDF: adresa, pojedinačno trajanje bez dolazaka, stvarni zbroj i potpisi",async()=>{
 const {reportParticipants,reportPeople}=await import("../src/pages/eventReportUtils.js");
 const members=[{id:"a",ime:"Ivan",prezime:"Horvat",duznosti:["Zapovjednik"]},{id:"b",ime:"Mia",prezime:"Barić",duznosti:["Zamjenik zapovjednika"]},{id:"c",ime:"Karlo",prezime:"Jugec"}];
 const event={id:"x",naziv:"Požar otvorenog prostora",vrstaDogadaja:"intervention",aktivnostKategorijaNaziv:"Požarne intervencije",lokacija:"Petrovsko",adresa:"Primjer ulice 1",pocetak:"2026-08-14T13:20:00Z",kraj:"2026-08-14T15:05:00Z",clanovi:["a","b","c"],clanSudjelovanje:[{id:"a",minutes:105,pocetak:"2026-08-14T13:20:00Z",kraj:"2026-08-14T15:05:00Z"},{id:"b",minutes:0}],intervencijaDetalji:{vodaL:0,pjeniloL:0,prahKg:0,co2Kg:5}};
 const p=reportParticipants(event,members);
 assert.deepEqual(p.rows,[["Mia Barić","0 h 00 min"],["Ivan Horvat","1 h 45 min"],["Karlo Jugec","Nije evidentirano"]]);
 assert.equal(p.minutes,105);assert.equal(p.recorded,2);
 assert.deepEqual(reportPeople({clanId:"c",fullName:"Drugo ime"},members),{reporter:"Karlo Jugec",commander:"Ivan Horvat",commanderCount:1});
 assert.equal(reportPeople({fullName:"Karlo Jugec"},[...members,{id:"d",ime:"Petar",prezime:"Horvat",duznosti:["Zapovjednik"]}]).commander,"");
 const pdf=createInterventionReport({event,clanovi:members,orgName:"DVD Petrovsko",reporter:"Karlo Jugec",commander:"Ivan Horvat"});
 assert.equal(pdf.getNumberOfPages(),1);assert.ok(pdf.output("arraybuffer").byteLength>10000);
 const {createEventReport}=await import("../src/services/interventionReport.js");
 for(const group of ["training","activity","youth","houseEntry"])assert.equal(createEventReport({event:{...event,vrstaDogadaja:group},group,clanovi:members}).getNumberOfPages(),1);
});

test("PDF generatori i fontovi učitavaju se uz aplikaciju; dijalog preuzima stil knjige",()=>{
 const read=p=>readFileSync(p,"utf8");
 const dialog=read("src/components/EventReportDialog.jsx");
 assert.match(dialog,/import \{createEventReport\} from "\.\.\/services\/interventionReport\.js"/);
 assert.doesNotMatch(dialog,/import\(["'].*interventionReport/);
 assert.match(dialog,/className="ft-books rs-report-dialog"><BookModal/);
 assert.match(read("src/pages/ReportSettings.css"),/\.ft-books\.rs-report-dialog\{display:contents;\}/);
 assert.doesNotMatch(read("src/components/ExpansionUI.jsx"),/import\(["'].*expansionReport/);
 assert.doesNotMatch(read("src/pages/EquipmentLabels.jsx"),/import\(["'](?:jspdf|.*reportFont)/);
});
