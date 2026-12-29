import test from "node:test";
import assert from "node:assert/strict";
import {availableModules,mayView,mayEdit,withRequiredViews,preset} from "../src/pages/permissionsUtils.js";
import {youthPeople,youthEventPayload,youthEventDraft,youthMemberPayload,youthAttendance,youthEvents} from "../src/pages/youthWorkspaceUtils.js";
import {isYouthMember} from "../src/pages/clanoviUtils.js";
import {isMentor} from "../src/pages/orgMode.js";
const a={active:true,role:"admin",orgType:"youth"};
test("Način rada podmlatka ograničava i administratora; standardna prava ostaju ista",()=>{
 const disabled=["terminal","vozila","inventar","oprema","zaduzenja","posudbe","atesti","kontrolnaKnjiga","najamDoma","lijecnicki","gorivo","hidranti","zadaci"];
 for(const k of disabled){assert.equal(mayView(a,k),false);assert.equal(mayEdit({...a,role:"member",permissions:{[k]:3}},k),false);assert.equal(mayView({...a,orgType:"standard"},k),true);}
 assert.equal(availableModules("youth").length,8);
 assert.equal(mayEdit(a,"dogadaji"),true);
 const mentor=withRequiredViews(preset("leader","youth"),"youth");
 assert.equal(mentor.clanovi,2);assert.equal(mentor.podmladak,2);assert.equal(mentor.vozila,0);
});
test("Mentori nisu djeca; kontakti roditelja nisu kontakti računa",()=>{
 const c=youthMemberPayload({ime:"Ana",prezime:"Test",uloga:"Mladež",imeRoditelja:"Maja Test",emailRoditelja:"parent@example.test",telefonRoditelja:"+385 99 123 456"});
 assert.equal(c.email,"");assert.equal(c.emailRoditelja,"parent@example.test");
 const m=youthMemberPayload({ime:"Iva",prezime:"Test",uloga:"Voditelj podmlatka i mladeži",imeRoditelja:"Ostalo"});
 assert.equal(isMentor(m),true);assert.equal(isYouthMember(m),false);assert.equal(m.imeRoditelja,"");
 assert.throws(()=>youthMemberPayload({ime:"A",prezime:"B",uloga:"Operativni"}));
});
test("Aktivnost čuva sudionike, rezultate i stvarno trajanje; operativne evidencije nisu uključene",()=>{
 const people=[{id:"a",ime:"Ana",prezime:"Test",uloga:"Podmladak"},{id:"b",ime:"Iva",prezime:"Test",uloga:"Mentor"},{id:"c",uloga:"Operativni"}];
 assert.equal(youthPeople(people).length,2);
 const form={naziv:"Natjecanje",kind:"Natjecanje",start:"2026-06-01T10:00",end:"2026-06-01T11:30",memberIds:["a","b","a"],team:"A",place:"2.",result:"90"};
 const event={...youthEventPayload(form,people),id:"e"};
 assert.equal(event.vrstaDogadaja,"youth");assert.deepEqual(event.clanovi,["a","b"]);assert.deepEqual(event.clanoviPodmlatka,["a"]);assert.deepEqual(event.vozila,[]);assert.equal(event.plasman,"2.");
 assert.equal(youthEventDraft(event).kind,"Natjecanje");
 assert.equal(youthEvents([event,{vrstaDogadaja:"training"}]).length,1);
 assert.deepEqual(youthAttendance([event],people).map(r=>r.minutes),[90,90]);
 assert.throws(()=>youthEventPayload({...form,memberIds:["c"]},people));
});
