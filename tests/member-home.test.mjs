import test from "node:test";
import assert from "node:assert/strict";
import {memberShortcuts,normalizeHomePreferences,moveShortcut,canFullView,canAddEvent,canScan} from "../src/pages/memberHomeUtils.js";
import {withRequiredViews,cleanPermissions,mayView,mayEdit} from "../src/pages/permissionsUtils.js";
const session=(grants={},role="member")=>({role,active:true,orgId:"a",permissions:grants,user:{uid:"u"}});
test("Članski prečaci i puni prikaz ne proširuju postojeće dozvole",()=>{
 const no=session(),admin=session({},"admin"),limited=session(withRequiredViews({vozila:2,prijedlozi:2,puniPrikaz:1}));
 assert.equal(canFullView(no),false);assert.equal(canFullView(admin),true);assert.equal(canFullView(limited),true);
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
