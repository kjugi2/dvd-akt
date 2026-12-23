import test from "node:test";
import assert from "node:assert/strict";
import {basePlanningForm,taskForm,planningPayload,taskPayload,planningCost,proposalDecision,proposalEditable,canReviewProposal,canConvertProposal,planningRows,overdueTask,planningTaskId} from "../src/pages/planningUtils.js";
import {cleanPermissions,requiredViews,NAV_GROUPS,mayEdit} from "../src/pages/permissionsUtils.js";
import {backupPlan} from "../src/services/backupData.js";
const a={role:"member",active:true,user:{uid:"a"},clanId:"p",permissions:cleanPermissions({prijedlozi:2,zadaci:1})};
const manager={...a,user:{uid:"m"},permissions:cleanPermissions({prijedlozi:3,zadaci:2,clanovi:1})};
const proposal={id:"p1",...planningPayload({...basePlanningForm(),title:"Kupiti cijevi",quantity:"2 kom",cost:"120,50"}),createdBy:"a",status:"Novi",taskId:""};
test("Prijedlozi i troškovi: opis, nabava, prioritet, iznos u centima",()=>{
 assert.equal(proposal.costCents,12050);assert.equal(planningCost(""),null);assert.equal(planningCost("0"),0);
 assert.throws(()=>planningCost("-5"));assert.throws(()=>planningCost("100,555"));assert.throws(()=>planningPayload(basePlanningForm()));
 assert.throws(()=>proposalDecision({status:"U zadacima"}));
});
test("Član može urediti samo svoj novi prijedlog; obrada i pretvaranje imaju zasebne ovlasti",()=>{
 assert.ok(proposalEditable(a,proposal));assert.ok(!proposalEditable(a,{...proposal,createdBy:"b"}));assert.ok(!proposalEditable(a,{...proposal,status:"Prihvaćen"}));
 assert.ok(!canReviewProposal(a,proposal));assert.ok(canReviewProposal(manager,proposal));assert.ok(canConvertProposal(manager,proposal));
 assert.ok(!canConvertProposal({...manager,permissions:{prijedlozi:3,zadaci:1,clanovi:1}},proposal));assert.ok(!canConvertProposal(manager,{...proposal,status:"Odbijen"}));
 assert.ok(!mayEdit(a,"zadaci"));assert.equal(planningTaskId("p1"),"prijedlog-p1");
});
test("Zadatak: postojeći član, rok i status; nepoznati član i nepravilan datum odbijeni",()=>{
 const form={...taskForm(proposal),assigneeId:"p",due:"2027-01-15"};
 const data=taskPayload(form,[{id:"p",ime:"Ana",prezime:"Test"}]);
 assert.equal(data.assigneeName,"Ana Test");assert.equal(data.status,"Za napraviti");assert.equal(data.costCents,12050);
 assert.throws(()=>taskPayload({...form,assigneeId:"drugi"},[]));assert.throws(()=>taskPayload({...form,due:"2027-02-31"},[]));
 assert.equal(taskPayload(form,[],{assigneeId:"p",assigneeName:"Ana Test"}).assigneeName,"Ana Test");
});
test("Moji zadaci, rok, hitnost, završeni poslovi i sortiranje",()=>{
 const rows=[{id:"1",title:"A",status:"Za napraviti",priority:"Normalan",assigneeId:"p",due:"2026-12-22"},{id:"2",title:"B",status:"U tijeku",priority:"Hitno",assigneeId:"x",due:"2027-01-01"},{id:"3",title:"C",status:"Dovršeno",priority:"Visok",assigneeId:"p",due:"2026-12-01"}];
 const today="2026-12-23";
 assert.deepEqual(planningRows(rows,{status:"overdue",today}).map(x=>x.id),["1"]);
 assert.deepEqual(planningRows(rows,{mine:true,clanId:"p",today}).map(x=>x.id),["1","3"]);
 assert.ok(!overdueTask(rows[2],today));
 assert.deepEqual(planningRows(rows,{status:"open",today}).map(x=>x.id),["1","2"]);
 assert.ok(requiredViews({zadaci:2}).includes("clanovi"));assert.deepEqual(requiredViews({zadaci:1,prijedlozi:2}),[]);
 assert.ok(NAV_GROUPS.find(g=>g.id==="planning").keys.includes("zadaci"));
 assert.deepEqual(backupPlan(["planiranje"])[0].collections,["prijedlozi","zadaci"]);
});
