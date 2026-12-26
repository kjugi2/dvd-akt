import test from "node:test";
import assert from "node:assert/strict";
import {cleanPreferences,mayRead,validMembership,zagrebDay,daysUntil,assignedTask,hasDailyAlert,messageFor,shouldNotifyBoard} from "../pushNotifications.js";
const member={role:"member",active:true,clanId:"x",permissions:{zadaci:1,kalendar:1,atesti:1}};
const task={status:"Za napraviti",assigneeId:"x",due:"2026-12-25"};
const rows={zadaci:[task],kalendar:[],clanovi:[],atesti:[],vozila:[]};
test("Aktivan račun, točno društvo i iste uloge; nevaljale dozvole odbijene",()=>{
 const index={role:"member",active:true,orgId:"a"};
 assert.equal(validMembership(index,member,{status:"active"},"a"),true);
 for(const [i,m,o,id] of [[index,member,{status:"inactive"},"a"],[index,member,{},"b"],[index,{...member,role:"admin"},{},"a"],[index,{...member,active:false},{},"a"],[index,member,null,"a"]])assert.equal(validMembership(i,m,o,id),false);
 assert.equal(mayRead(member,"clanovi"),false);assert.equal(mayRead({...member,permissions:{zadaci:4}},"zadaci"),false);
 assert.deepEqual(cleanPreferences({tasks:true,calendar:1,deadlines:false,extra:true}),{tasks:true,calendar:false,deadlines:false,announcements:false,operational:false});
});
test("Dodijeljeni zadatak samo primatelju s pravom i samo pri novoj dodjeli",()=>{
 assert.equal(assignedTask(null,task,member),true);
 assert.equal(assignedTask(task,{...task,title:"izmjena"},member),false);
 assert.equal(assignedTask(null,task,{...member,clanId:"y"}),false);
 assert.equal(assignedTask(null,task,{...member,permissions:{}}),false);
 assert.equal(assignedTask(null,{...task,status:"Dovršeno"},member),false);
});
test("Dnevni rokovi, hrvatsko vrijeme, bez privatnog najma i bez neodobrenih modula",()=>{
 assert.equal(zagrebDay(new Date("2026-12-24T23:30:00Z")),"2026-12-25");
 assert.equal(daysUntil("2026-02-31","2026-02-01"),Infinity);
 const p={tasks:true,calendar:true,deadlines:true},today="2026-12-24";
 assert.equal(hasDailyAlert(p,member,rows,today),true);
 const blank={...rows,zadaci:[],clanovi:[{lijecnicki:today}],kalendar:[{kind:"rental",status:"confirmed",start:today+"T10:00"}]};
 assert.equal(hasDailyAlert(p,member,blank,today),false);
 assert.equal(hasDailyAlert(p,member,{...blank,atesti:[{vrijediDoYMD:"2026-12-31"}]},today),true);
 assert.equal(hasDailyAlert(p,member,{...blank,kalendar:[{kind:"activity",status:"planned",start:today+"T10:00"}]},today),true);
});
test("Poruka sadrži samo generički tekst i službenu poveznicu",()=>{
 const m=messageFor("token");
 assert.equal(m.notification.title,"FireTrack");assert.equal(m.webpush.fcmOptions.link,"https://firetrack-hr.web.app/#/obavijesti");assert.equal(m.data,undefined);
});

test("Push oglasa samo pri objavi, aktivnoj objavi i ovlasti za pregled",()=>{
 const post={notify:true,archived:false};
 assert.equal(shouldNotifyBoard(null,post,member),false);
 const reader={...member,permissions:{oglasnaPloca:1}};
 assert.equal(shouldNotifyBoard(null,post,reader),true);
 assert.equal(shouldNotifyBoard(post,post,reader),false);
 assert.equal(shouldNotifyBoard(null,{...post,notify:false},reader),false);
 assert.equal(shouldNotifyBoard(null,{...post,archived:true},reader),false);
});
