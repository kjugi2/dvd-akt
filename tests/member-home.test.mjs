import test from "node:test";
import assert from "node:assert/strict";
import {memberShortcuts,normalizeHomePreferences,moveShortcut,canFullView,canAddEvent,canScan,isMobileDevice,memberViewState,memberViewKey,readMemberView,writeMemberView} from "../src/pages/memberHomeUtils.js";
import {withRequiredViews,cleanPermissions,mayView,mayEdit} from "../src/pages/permissionsUtils.js";
const session=(grants={},role="member")=>({role,active:true,orgId:"a",permissions:grants,user:{uid:"u"}});
test("Članski prečaci i puni prikaz ne proširuju postojeće dozvole",()=>{
 const no=session(),admin=session({},"admin"),limited=session(withRequiredViews({vozila:2,prijedlozi:2,puniPrikaz:1}));
 assert.equal(canFullView(no),true);assert.equal(canFullView(admin),true);assert.equal(canFullView(limited),true);
 assert.equal(canFullView({...no,active:false}),false);
 assert.equal(mayView(no,"puniPrikaz"),false);
 assert.equal(mayView(no,"vozila"),false);
 assert.equal(mayView(limited,"dogadaji"),true);assert.equal(mayEdit(limited,"dogadaji"),false);assert.equal(canAddEvent(limited),false);
 assert.equal(canScan(no),false);
 assert.equal(memberShortcuts(no).some(x=>x.id==="trips"),false);
 assert.equal(memberShortcuts(limited).find(x=>x.id==="trips").choices.length,2);
 assert.deepEqual(memberShortcuts(limited).find(x=>x.id==="faults").choices.map(x=>x.id),["vehicleFault"]);
 assert.equal(memberShortcuts({...admin,active:false}).length,0);
 assert.equal(cleanPermissions({puniPrikaz:1}).puniPrikaz,1);
});
test("Raspored odbacuje nepoznate, ponovljene i opozvane prečace",()=>{
 const all=memberShortcuts(session({},"admin"));
 assert.equal(normalizeHomePreferences(null,all).shortcuts.length,5);
 assert.equal(normalizeHomePreferences({shortcuts:all.map(a=>a.id)},all).shortcuts.length,6);
 assert.deepEqual(normalizeHomePreferences({shortcuts:["trips","trips","fake","ownGear"],cards:["notices","fake","notices"]},all),{shortcuts:["trips","ownGear"],cards:["notices"]});
 assert.deepEqual(normalizeHomePreferences({shortcuts:["trips"],cards:[]},memberShortcuts(session())),{shortcuts:[],cards:[]});
 assert.deepEqual(moveShortcut(["a","b"],0,1),["b","a"]);
 assert.deepEqual(moveShortcut(["a","b"],0,-1),["a","b"]);
});

test("Puni prikaz na laptopu uvijek, a na mobitelu je izbornik osobni izbor",()=>{
 const member=session(),admin=session({},"admin");
 assert.equal(isMobileDevice({userAgent:"Mozilla/5.0 (Windows NT 10.0; Win64; x64)"}),false);
 assert.equal(isMobileDevice({userAgent:"Mozilla/5.0 (Windows NT 10.0; Win64; x64)",touchViewport:true}),false);
 assert.equal(isMobileDevice({userAgent:"Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"}),true);
 assert.equal(isMobileDevice({userAgent:"Mozilla/5.0 (Linux; Android 15) Mobile Safari/537.36"}),true);
 assert.equal(isMobileDevice({mobileHint:true}),true);
 assert.equal(isMobileDevice({touchViewport:true}),true);
 for(const account of [member,admin]){
  for(const mode of ["full","compact"]){
   assert.deepEqual(memberViewState(account,{mobile:false,mode}),{canChoose:false,compact:false});
  }
  assert.deepEqual(memberViewState(account,{mobile:true,mode:"compact"}),{canChoose:true,compact:true});
  assert.deepEqual(memberViewState(account,{mobile:true,mode:"full"}),{canChoose:true,compact:false});
 }
 assert.deepEqual(memberViewState(member,{mobile:true,standalone:true}),{canChoose:false,compact:false});
 assert.deepEqual(memberViewState({...member,loading:true},{mobile:true}),{canChoose:false,compact:false});
 assert.deepEqual(memberViewState({...member,active:false},{mobile:true}),{canChoose:false,compact:false});
});
test("Izbor prikaza ostaje lokalni za određeni račun i društvo",()=>{
 const values=new Map(),storage={getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)};
 const a=session(),b={...a,user:{uid:"b"}},c={...a,orgId:"c"};
 const key=memberViewKey(a);
 assert.equal(readMemberView(storage,key),"compact");
 writeMemberView(storage,key,"full");
 assert.equal(readMemberView(storage,key),"full");
 assert.equal(readMemberView(storage,memberViewKey(b)),"compact");
 assert.equal(readMemberView(storage,memberViewKey(c)),"compact");
 assert.equal(memberViewKey({...a,active:false}),null);
 assert.equal(readMemberView({getItem(){throw Error("blocked");}},key),"compact");
 assert.doesNotThrow(()=>writeMemberView({setItem(){throw Error("blocked");}},key,"compact"));
});
