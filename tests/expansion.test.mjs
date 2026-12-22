import test from "node:test";
import assert from "node:assert/strict";
import {calendarPayload,calendarConflict,checklistPayload,fuelPayload,fuelConsumption,hydrantPayload,hydrantInspection,mapPoint,mapLatLng,eventFromPlan} from "../src/pages/expansionUtils.js";
import {qrMatrix,equipmentQRLink} from "../src/pages/qrUtils.js";
import {MODULES,cleanPermissions,requiredViews} from "../src/pages/permissionsUtils.js";
const members=[{id:"p",ime:"Test",prezime:"Član"}],cars=[{id:"v",oznaka:"V1",model:"MAN"}];
test("Najam rezervira dom, privatni kontakt i iznos ostaju zasebni; susjedni termini dopušteni",()=>{
 const a=calendarPayload({name:"Privatno",start:"2027-01-01T10:00",end:"2027-01-01T12:00",price:100,advance:30,status:"confirmed"},"rental");
 assert.equal(a.pub.title,"Najam vatrogasnog doma");assert.equal(a.pub.name,undefined);assert.equal(a.priv.priceCents,10000);
 assert.ok(calendarConflict(a.pub,[{...a.pub,id:"r"}]));assert.equal(calendarConflict({...a.pub,start:a.pub.end,end:"2027-01-01T13:00"},[a.pub]),null);
 assert.throws(()=>calendarPayload({start:a.pub.end,end:a.pub.start},"activity"));
});
test("Kontrola opreme ne dopušta označavanje manjka kao ispravno",()=>{
 const items=[{key:"asset-i",assetId:"i",expected:2,label:"Cijev",unit:"kom"}],f={memberId:"p",date:"2026-12-01",type:"Tjedni",answers:{"asset-i":{actual:1,status:"ok"}}};
 assert.throws(()=>checklistPayload(f,cars[0],items,members));f.answers["asset-i"].status="missing";assert.equal(checklistPayload(f,cars[0],items,members).items[0].actual,1);
});
test("Gorivo i puni spremnici, potrošnja se ne izmišlja",()=>{
 const f=fuelPayload({memberId:"p",kind:"vehicle",targetId:"v",type:"Dizel",date:"2026-12-01",liters:50,price:1.55,km:1000,full:true},cars,[],members);
 assert.equal(f.costCents,7750);assert.equal(fuelConsumption([f]),null);
 assert.equal(fuelConsumption([f,{...f,km:1100,liters:12,full:false},{...f,km:1200,liters:28,date:"2026-12-02"}]),20);
});
test("Hidranti, pregled, koordinatna projekcija",()=>{
 const h=hydrantPayload({name:"H1",type:"Nadzemni",lat:"46.1",lng:"15.9"});
 assert.throws(()=>hydrantPayload({...h,lat:98}));assert.throws(()=>hydrantInspection({memberId:"p",status:"Ispravan",date:"2026-12-01",nextDate:"2026-11-01"},h,members));
 const p=mapPoint(h.lat,h.lng,15),q=mapLatLng(p.x,p.y,15);assert.ok(Math.abs(q.lat-h.lat)<1e-8&&Math.abs(q.lng-h.lng)<1e-8);
});
test("QR i odvojene dozvole",()=>{
 const qr=equipmentQRLink("test","MP001",2);assert.match(qr,/oprema=MP001&komad=2/);assert.equal(qrMatrix(qr).length,41);
 assert.throws(()=>qrMatrix("a".repeat(135)));
 for(const key of ["kalendar","najamDoma","qrOprema","preglediVozila","gorivo","osobnaOprema","hidranti"])assert.ok(MODULES.some(m=>m[0]===key)&&cleanPermissions({[key]:2})[key]===2);
 assert.ok(requiredViews({najamDoma:1}).includes("kalendar"));assert.ok(!requiredViews({kalendar:1}).includes("najamDoma"));
});
