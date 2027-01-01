import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {UPDATE_LOG,filterUpdates,localUpdateDate} from "../src/pages/updateLogData.js";

test("Update log has unique dates and valid newest-first entries",()=>{
  assert.equal(new Set(UPDATE_LOG.map(e=>e.date)).size,UPDATE_LOG.length);
  assert.deepEqual(filterUpdates("").map(e=>e.date),UPDATE_LOG.map(e=>e.date));
  assert.ok(UPDATE_LOG.every(e=>/^\d{4}-\d{2}-\d{2}$/.test(e.date)&&e.title&&e.changes.length));
  assert.equal(localUpdateDate("2027-01-01"),"1. 1. 2027.");
});
test("Update log search is case insensitive and includes details and date",()=>{
  assert.ok(filterUpdates("  INVENTURA ").some(e=>e.date==="2027-01-01"));
  assert.equal(filterUpdates("2026-12-25").length,1);
  assert.equal(filterUpdates("NEPOSTOJEĆI POJAM").length,0);
});
test("Update log routes are restricted to admin workspaces and SuperAdmin shell",()=>{
  const shell=readFileSync("src/App.jsx","utf8");
  assert.match(shell,/<SuperAdminGate>[\s\S]+?<\/SuperAdminGate>[\s\S]+?path="azuriranja" element=\{<UpdateLog \/>\}/);
  const routes=readFileSync("src/components/AppOrgRoutes.jsx","utf8");
  assert.match(routes,/path="\/azuriranja" element=\{role==="admin"&&session.active\?<UpdateLog\/>:/);
  const nav=readFileSync("src/components/Sidebar.jsx","utf8");
  assert.match(nav,/label:"Dnevnik ažuriranja"/);
  assert.match(nav,/role==="superadmin"\?<>{link\("\/superadmin"[^\n]*link\("\/superadmin\/azuriranja"/);
  assert.match(nav,/role==="admin"&&<div className="ft-nav-group ft-nav-admin">/);
});
