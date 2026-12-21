import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isOrgActive, isUserActive, roleLabel, filterRecords, recordCounts } from "../src/pages/superAdminUtils.js";
import { matchRoutes } from "react-router-dom";
const orgs=[{id:"1",name:"DVD Petrovsko",status:"active"},{id:"2",name:"DVD Škaričevo",status:"inactive"},{id:"3",name:"DVD Stari"}];
test("Superadmin retains existing organization status meanings and filters the full list",()=>{
  assert.equal(isOrgActive(orgs[2]),true);
  assert.deepEqual(recordCounts(orgs),{total:3,active:2,inactive:1});
  assert.deepEqual(filterRecords(orgs,"  DVD ŠKARIČEVO  ","all"),[orgs[1]]);
  assert.deepEqual(filterRecords(orgs,"","inactive"),[orgs[1]]);
  assert.deepEqual(filterRecords(orgs,"Petrovsko","inactive"),[]);
});
test("User list displays only actual active grants and localized roles",()=>{
  const users=[{fullName:"Ana Horvat",email:"ana@example.test",role:"admin",active:true},{fullName:"Ivan Horvat",role:"member",active:false},{fullName:"Nepoznat"}];
  assert.deepEqual(recordCounts(users,"user"),{total:3,active:1,inactive:2});
  assert.equal(isUserActive(users[2]),false);
  assert.equal(roleLabel("admin"),"Administrator");
  assert.equal(roleLabel("member"),"Član");
  assert.deepEqual(filterRecords(users,"ANA@","all","user"),[users[0]]);
  assert.deepEqual(filterRecords(users,"administrator","active","user"),[users[0]]);
});
test("Both superadmin routes are nested under the existing auth gates and share the app shell",()=>{
  const src=readFileSync("src/App.jsx","utf8");
  assert.match(src,/path="\/superadmin"\s+element=\{\s*<AuthGate>\s*<SuperAdminGate>\s*<AppShell[^>]*><Outlet \/><\/AppShell>/);
  assert.match(src,/<Route index element=\{<SuperAdmin \/>\} \/>/);
  assert.match(src,/<Route path=":orgId" element=\{<SuperAdminOrg \/>\} \/>/);
  const routes=[{path:"/superadmin",children:[{index:true,id:"list"},{path:":orgId",id:"users"}]},{path:"/*",id:"dvd"}];
  assert.equal(matchRoutes(routes,"/superadmin").at(-1).route.id,"list");
  assert.equal(matchRoutes(routes,"/superadmin/test-dvd").at(-1).params.orgId,"test-dvd");
  assert.equal(matchRoutes(routes,"/app/test-dvd").at(-1).route.id,"dvd");
});
test("The shell keeps per-user theme selection and the organization route resets its form state",()=>{
  const shell=readFileSync("src/components/AppShell.jsx","utf8");
  assert.match(shell,/firetrack:theme:/);
  assert.match(shell,/data-ft-theme=\{theme\}/);
  const org=readFileSync("src/pages/SuperAdminOrg.jsx","utf8");
  assert.match(org,/<SuperAdminOrgDetail key=\{orgId\} orgId=\{orgId\}/);
});
