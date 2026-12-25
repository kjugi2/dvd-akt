import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {terminalActions,terminalActionGroups,terminalSnapshot,terminalClock,terminalReturnPath,canRecordPresence} from "../src/pages/terminalUtils.js";
import {loginDestination} from "../src/pages/loginUtils.js";
import {withRequiredViews,mayView,cleanPermissions} from "../src/pages/permissionsUtils.js";
const member=(permissions,extra={})=>({orgId:"a",active:true,role:"member",permissions,clanId:"x",user:{uid:"x",email:"x@example.test"},...extra});
test("Terminal ne dodjeljuje dodatne ovlasti i prečaci zadržavaju povratak",()=>{
  assert.equal(terminalActions(member({terminal:1,dogadaji:3})).length,0);
  assert.equal(terminalActions(member({terminal:2,dogadaji:2})).length,0);
  const actions=terminalActions(member(withRequiredViews({terminal:2,dogadaji:2,vozila:2})));
  assert.equal(actions.length,6);
  assert.equal(actions[0].to,"/app/a/intervencije?novi=1&novaVrsta=intervention&terminal=1");
  assert.ok(actions.every(a=>terminalReturnPath(a.to)==="/app/a/terminal"));
  assert.equal(mayView(member({terminal:1}),"terminalPresence"),true);
  assert.equal(mayView(member({terminal:1}),"terminalLog"),false);
  assert.equal(cleanPermissions({terminal:8}).terminal,0);
  assert.equal(canRecordPresence(member({terminal:2})),true);
  assert.equal(canRecordPresence(member({terminal:1})),false);
  assert.equal(canRecordPresence(member({terminal:2},{isSuperAdmin:true})),false);
  assert.equal(canRecordPresence(member({terminal:2},{clanId:null})),false);
});
test("Poveznica vraća prijavljenog korisnika u vlastito društvo",()=>{
  assert.equal(loginDestination("a",false,"/app/a/terminal"),"/app/a/terminal");
  assert.equal(loginDestination("a",false,"/app/b/terminal"),"/app/a");
  assert.equal(loginDestination(null,true,"/app/b/terminal"),"/app/b/terminal");
  assert.equal(terminalReturnPath("https://external.test/app/a/terminal"),null);
  assert.equal(terminalReturnPath("/app/a/dogadaji"),null);
});
test("Sat Zagreb, nepoznati podaci nisu nula, privatni naziv najma se ne prikazuje",()=>{
  const now=new Date("2026-12-25T14:00:00Z");
  assert.equal(terminalClock(now).time,"15:00:00");
  assert.equal(terminalClock(new Date("2026-06-01T14:00:00Z")).time,"16:00:00");
  const data={terminalPresence:[{inside:true},{inside:false}],vozila:[{}, {operativniIzlasci:[{izlazak:"2026-12-25"}]}, {status:"U servisu"}],posudbe:[{planiraniPovrat:"2026-12-24"},{razduzenoDatum:"2026-12-24"}],
    kalendar:[{id:"1",kind:"rental",title:"Privatni najam",start:"2026-12-26T12:00",end:"2026-12-26T14:00",status:"confirmed"},{id:"2",kind:"activity",title:"Vježba",start:"2026-12-24T12:00",end:"2026-12-24T14:00",status:"confirmed"}]};
  const s=terminalSnapshot(data,{terminalPresence:true,vozila:true,posudbe:true,kalendar:true},now);
  assert.deepEqual([s.present,s.garage,s.trips,s.badVehicles,s.loans,s.overdue,s.faults],[1,2,1,1,1,1,null]);
  assert.equal(s.upcoming.length,1);assert.equal(s.upcoming[0].title,"Najam vatrogasnog doma");
  assert.equal(terminalSnapshot(data,{},now).present,null);
});

test("Tri povezana para imaju samo jedan gumb i zadržavaju ovlaštene prečace",()=>{
  const admin={orgId:"a",active:true,role:"admin"},tiles=terminalActionGroups(admin);
  assert.equal(tiles.length,9);
  assert.deepEqual(tiles.find(t=>t.id==="events").choices.map(a=>a.id),["intervention","training"]);
  assert.deepEqual(tiles.find(t=>t.id==="trips").choices.map(a=>a.id),["tripStart","tripEnd"]);
  assert.deepEqual(tiles.find(t=>t.id==="loans").choices.map(a=>a.id),["loanStart","loanEnd"]);
  assert.deepEqual(tiles.flatMap(t=>t.choices||[t]).map(t=>t.to).sort(),terminalActions(admin).map(t=>t.to).sort());
  assert.deepEqual(terminalActionGroups(member({terminal:1,dogadaji:3})),[]);
  const allowed=terminalActionGroups(member(withRequiredViews({terminal:2,posudbe:2})));
  assert.deepEqual(allowed.map(t=>t.id),["loans"]);
  assert.equal(allowed[0].choices.length,2);
});
test("Izbornik je sklopljen pri prijavi, a prisutnost je prvi gumb",()=>{
  const sidebar=readFileSync("src/components/Sidebar.jsx","utf8");
  assert.match(sidebar,/\[expanded,setExpanded\]=useState\(\{\}\)/);
  assert.match(sidebar,/useEffect\(\(\)=>setExpanded\(\{\}\),\[orgId,session\.user\?\.uid\]\)/);
  assert.match(sidebar,/hidden=\{!open\}/);
  const terminal=readFileSync("src/pages/Terminal.jsx","utf8");
  assert.ok(terminal.indexOf('className="ft-term-presence-hero"')<terminal.indexOf("actions.map(tile"));
  assert.match(terminal,/selection==="presence"&&<TerminalDialog/);
  assert.match(terminal,/selectedGroup\.choices\.map/);
});

test("Terminal boje nadjačavaju naslijeđeni globalni sivi stil gumba",()=>{
  const css=readFileSync("src/pages/Terminal.css","utf8");
  assert.match(css,/^\.ft-terminal button\.ft-term-presence-hero\{[^}]*min-height:112px;/m);
  // Strong scope (four class/attribute selectors before the control) and
  // explicit important declarations also win against the legacy hover rule.
  assert.match(css,/\.app-container\.ft-terminal-shell\[data-ft-theme\] \.ft-terminal :is\(button,a\.ft-term-action,\.ft-term-header-actions a\)\s*\{[^}]*background:var\(--term-button-bg,var\(--ft-surface\)\)!important;[^}]*color:var\(--term-button-ink,var\(--ft-text\)\)!important;/);
  assert.match(css,/\.ft-terminal :is\(\.ft-term-presence-hero,\.ft-term-presence-buttons \.arrival\)\s*\{[^}]*--term-button-bg:#13774b;[^}]*--term-button-ink:#fff;/);
  assert.match(css,/\.ft-terminal :is\(\.ft-term-action\.red,\.ft-term-presence-buttons \.departure\)\s*\{[^}]*--term-button-bg:#b9292c;[^}]*--term-button-ink:#fff;/);
  assert.match(css,/\.ft-terminal \.ft-term-action\.amber\s*\{[^}]*--term-button-bg:var\(--ft-amber-soft\);/);
});
