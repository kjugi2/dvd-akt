import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {idleLimit,idlePhase,remainingIdle,activityTime,sessionActivityKey,countdownLabel} from "../src/pages/sessionUtils.js";
import {scopedSuperSession} from "../src/pages/superAdminSession.js";
import {accountForPerson,accountStatus,inviteLink} from "../src/services/accountAccess.js";

test("SuperAdmin ima 30, ostali 60 minuta neaktivnosti; upozorenje počinje dvije minute prije",()=>{
  const t=1000;
  assert.equal(idleLimit(true),1800000);assert.equal(idleLimit(false),3600000);
  assert.equal(idlePhase(t,t+28*60000-1,true),"active");
  assert.equal(idlePhase(t,t+28*60000,true),"warning");
  assert.equal(idlePhase(t,t+30*60000,true),"expired");
  assert.equal(idlePhase(t,t+30*60000,false),"active");
  assert.equal(idlePhase(t,t+58*60000,false),"warning");
  assert.equal(idlePhase(t,t+60*60000,false),"expired");
  assert.equal(remainingIdle(t+15*60000,t+30*60000,true),15*60000);
  assert.equal(countdownLabel(91000),"1:31");
  assert.equal(activityTime("500",1000),500);
  assert.equal(activityTime("2000",1000),null);
  const a={uid:"a",metadata:{lastSignInTime:"a"}};
  assert.notEqual(sessionActivityKey(a),sessionActivityKey({...a,metadata:{lastSignInTime:"b"}}));
});
test("SuperAdmin odabire samo potvrđeno aktivno društvo; identitet ostaje isti",()=>{
  const base={role:"superadmin",user:{uid:"owner"},active:true,isSuperAdmin:true,loading:false};
  const verified={uid:"owner",orgId:"a",ready:true,org:{name:"DVD A",status:"active"}};
  assert.equal(scopedSuperSession(base,"a",null).loading,true);
  const scope=scopedSuperSession(base,"a",verified);
  assert.equal(scope.role,"admin");assert.equal(scope.isSuperAdmin,true);assert.equal(scope.user,base.user);assert.equal(scope.orgId,"a");
  assert.equal(scopedSuperSession(base,"b",verified).active,false);
  assert.equal(scopedSuperSession(base,"a",{...verified,org:{status:"inactive"}}).active,false);
  assert.equal(scopedSuperSession(base,null,verified),base);
  const ordinary={...base,role:"admin",isSuperAdmin:false,orgId:"b"};
  assert.equal(scopedSuperSession(ordinary,"a",verified),ordinary);
});
test("Pristup nije isto što i registracija; članovi se povezuju po ID-u ili po e-mailu nepovezanog računa",()=>{
  const old={id:"test@example.test",active:true},linked={id:"different@example.test",clanId:"1",active:true,firstLoginAt:{}};
  const person={id:"1",email:"TEST@example.test"};
  assert.equal(accountForPerson(person,[old,linked]),linked);
  assert.equal(accountForPerson(person,[old]),old);
  assert.equal(accountForPerson(person,[{...old,clanId:"other"}]),null);
  assert.equal(accountStatus(null),"Bez pristupa");
  assert.equal(accountStatus(old),"Prva prijava nije zabilježena");
  assert.equal(accountStatus(linked),"Aktivan pristup");
  assert.equal(accountStatus({...linked,active:false}),"Pristup isključen");
  assert.equal(inviteLink("http://localhost:5173/#/app/1","firetrack-example"),"https://firetrack-example.web.app/#/registracija");
  assert.equal(inviteLink("https://site.test/?a=b#/app/1"),"https://site.test/#/registracija");
});
test("Jedan obrazac pristupa za oba panela, povratak u SuperAdmin i timeout izvan radnih ruta",()=>{
 const read=p=>readFileSync(p,"utf8");
 assert.match(read("src/pages/SuperAdminOrg.jsx"),/<Korisnici orgId=\{orgId\}/);
 assert.match(read("src/pages/SuperAdmin.jsx"),/Ulaz u društvo/);
 assert.match(read("src/components/AppShell.jsx"),/Povratak u SuperAdmin/);
 assert.match(read("src/App.jsx"),/<SessionTimeout><AppRouter\/><\/SessionTimeout>/);
 assert.match(read("src/components/SessionTimeout.jsx"),/visibilitychange/);
 assert.match(read("src/components/UserBadge.jsx"),/isSuperAdmin\?roleNames.superadmin/);
});
