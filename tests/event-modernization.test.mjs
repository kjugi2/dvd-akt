import test from "node:test";
import assert from "node:assert/strict";
import {EVENT_GROUPS,eventGroup,categoryGroup,filterEvents,HOUSE_ENTRY_CATEGORY_ID,eventExtraFields} from "../src/pages/dogadajiUtils.js";
import {durationOffset,DURATION_SHORTCUTS,clockText} from "../src/pages/eventTimeUtils.js";
import {descriptionPayload,descriptionDraft,descriptionRuns,formatDescriptionSelection} from "../src/pages/descriptionUtils.js";
import {displayMemberRole,memberParticipantLabel,compareMembers,memberOptions,memberPayload,filterMembers,toggleChoice,SPECIALTY_OPTIONS} from "../src/pages/clanoviUtils.js";
import {createEventReport} from "../src/services/interventionReport.js";
import {readFileSync} from "node:fs";
test("Vježba i ulazak su vrste događaja; stari zapisi i izričite nove oznake ostaju ispravne",()=>{
 assert.deepEqual(EVENT_GROUPS.map(([id])=>id),["intervention","activity","training","youth","houseEntry"]);
 const rows=[{id:"old",vrstaDogadaja:"activity",aktivnostKategorijaId:HOUSE_ENTRY_CATEGORY_ID,razlogUlaska:"Održavanje"},{id:"training",vrstaDogadaja:"activity",tip:"Vježba"},{id:"new",vrstaDogadaja:"activity",vrstaDogadajaVersion:2,tip:"Vježba"},{id:"children",vrstaDogadaja:"youth",tip:"Vježba"}];
 assert.deepEqual(rows.map(r=>eventGroup(r)),["houseEntry","training","activity","youth"]);
 assert.deepEqual(filterEvents(rows,{group:"houseEntry"}).map(r=>r.id),["old"]);
 assert.equal(categoryGroup({naziv:"Vježbe podmlatka"}),"youth");
 assert.equal(categoryGroup({naziv:"Vježbe",vrstaDogadaja:"activity"}),"training");
 assert.throws(()=>eventExtraFields("houseEntry",true,{}));
});
test("Prečaci trajanja računaju od početka, uključujući prelazak ponoći",()=>{
 const start=new Date(2026,11,22,23,50);
 assert.deepEqual(DURATION_SHORTCUTS.map(([v])=>v),[15,30,45,60,120]);
 for(const [minutes] of DURATION_SHORTCUTS)assert.equal(+durationOffset(start,minutes)-+start,minutes*60000);
 const end=durationOffset(start,15);assert.equal(end.getDate(),23);assert.equal(clockText(end),"00:05");
 assert.equal(durationOffset(null,30),null);
});
test("Oblikovanje se čuva bez HTML-a; stariji običan tekst ostaje netaknut",()=>{
 const original={opis:"Doslovno **tekst** __ i \\."};
 assert.equal(descriptionPayload(descriptionDraft(original)).opis,original.opis);
 const source="**Požar** i __vježba__\n<img onerror=alert(1)>";
 const data=descriptionPayload(source);
 assert.equal(data.opis,"Požar i vježba\n<img onerror=alert(1)>");
 assert.equal(descriptionDraft(data),source);
 assert.ok(descriptionRuns(source).some(r=>r.bold&&r.text==="Požar"));
 assert.ok(descriptionRuns(source).some(r=>r.underline&&r.text==="vježba"));
 const next=formatDescriptionSelection("Opis",0,4,"**");
 assert.equal(next.source,"**Opis**");
 assert.equal(formatDescriptionSelection(next.source,next.start,next.end,"**").source,"Opis");
 assert.equal(descriptionPayload("**__Oboje__**").opis,"Oboje");
});
test("Članovi se sortiraju po prezimenu i imenu, dužnosti i specijalnosti ostaju višestruke",()=>{
 const legacy={id:"1",ime:"Ana",prezime:"Žagar",uloga:"Izvršni (djelatni) član",duznosti:["Spremištar","Član zapovjedništva"],specijalnosti:["Stara specijalnost"]};
 const people=[legacy,{id:"2",ime:"Ivo",prezime:"Horvat",uloga:"Operativni član",duznosti:["Zapovjednik"]},{id:"3",ime:"Ana",prezime:"Horvat",uloga:"Operativni član"}];
 assert.deepEqual(people.slice().sort(compareMembers).map(p=>p.id),["3","2","1"]);
 assert.equal(displayMemberRole(legacy.uloga),"Neoperativni");
 assert.deepEqual(memberOptions(people,"uloga"),["Neoperativni","Operativni"]);
 assert.equal(filterMembers(people,{role:"Izvršni član"})[0].id,"1");
 assert.equal(memberParticipantLabel(people[1]),"Operativni · Zapovjednik");
 const spec=toggleChoice(legacy.specijalnosti,SPECIALTY_OPTIONS[0].label);
 assert.deepEqual(memberPayload({...legacy,specijalnosti:spec}).specijalnosti,["Stara specijalnost","Vozač C kategorije"]);
 assert.deepEqual(toggleChoice(spec,"vozač c kategorije"),legacy.specijalnosti);
});
test("Sve vrste događaja izvoze zajednički PDF, s hrvatskim slovima i oblikovanim opisom",()=>{
 for(const [group] of EVENT_GROUPS){
  const pdf=createEventReport({event:{id:group,naziv:"Vježba – ČĆŽŠĐ",...descriptionPayload("**Podebljano** __podcrtano__\n"+"Dugački tekst ".repeat(120)),razlogUlaska:"Pregled opreme"},group,orgName:"DVD Petrovsko"});
  assert.ok(pdf.output("arraybuffer").byteLength>10000);
 }
 const page=readFileSync("src/pages/Dogadaji.jsx","utf8");
 assert.match(page,/<EventReportDialog/);assert.match(readFileSync("src/components/EventReportDialog.jsx","utf8"),/createEventReport\(/);assert.match(page,/durationFrom=\{pocetak\}/);assert.match(page,/setLokacija\("Vatrogasni dom"\)/);
 assert.match(readFileSync("src/pages/Pocetna.jsx","utf8"),/Dodaj događaj\/intervenciju/);
});
