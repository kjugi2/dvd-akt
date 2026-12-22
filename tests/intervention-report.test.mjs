import test from "node:test";
import assert from "node:assert/strict";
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
});
