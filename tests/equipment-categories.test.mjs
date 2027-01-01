import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DEFAULT_INVENTORY_PREFIXES,activeInventoryCategories,categoryPlan,inventorySeries,nextInventoryNumber} from "../src/pages/inventoryNumbering.js";
import {eventEquipmentCatalog,equipmentOptions,eventInventoryId,equipmentSnapshot,eventEquipmentName} from "../src/pages/eventEquipment.js";

const initial={prefixes:{...DEFAULT_INVENTORY_PREFIXES},hidden:[]};
test("Custom categories are shared with inventory numbering; rename and hide do not release previous series",()=>{
 const added=categoryPlan(initial,"add","","Hidraulični alati","HA-");
 assert.ok(activeInventoryCategories(added).includes("Hidraulični alati"));
 assert.equal(nextInventoryNumber("Hidraulični alati",{"HA-":4},added.prefixes),"HA-005");
 const renamed=categoryPlan(added,"rename","Hidraulični alati","Tehnička oprema");
 assert.equal(renamed.moveTo,"Tehnička oprema");
 assert.deepEqual(inventorySeries("Hidraulični alati",renamed.prefixes),inventorySeries("Tehnička oprema",renamed.prefixes));
 assert.ok(!activeInventoryCategories(renamed).includes("Hidraulični alati"));
 const restored=categoryPlan(renamed,"restore","Hidraulični alati");
 assert.ok(activeInventoryCategories(restored).includes("Hidraulični alati"));
 assert.throws(()=>categoryPlan(added,"add","","HIDRAULIČNI ALATI","H"));
 assert.throws(()=>categoryPlan(initial,"hide","Armature","Armature"));
});
test("Event equipment selection uses inventory references, preserves historical names and excludes retired assets",()=>{
 const rows=eventEquipmentCatalog([{id:"A001",naziv:"Mlaznica",inv:"A001",kategorija:"Armature"},{id:"A002",naziv:"Pumpa",inv:"A002",status:"Rashodovano"}],[{id:"old",naziv:"Stara oprema"}]);
 assert.equal(rows.find(r=>r.id==="old").naziv,"Stara oprema");
 assert.deepEqual(equipmentOptions(rows,"a001").map(r=>r.id),[eventInventoryId("A001")]);
 assert.deepEqual(equipmentOptions(rows,"Armature").map(r=>r.id),[eventInventoryId("A001")]);
 assert.equal(equipmentOptions(rows,"Pumpa").length,0);
 assert.equal(equipmentOptions(rows,"Stara").length,0);
});
test("Old equipment route remains, but its navigation item is hidden; category navigation opens new page",()=>{
 const nav=readFileSync("src/components/Sidebar.jsx","utf8");
 assert.match(nav,/key!=="oprema"&&visible\(key\)/);
 assert.match(nav,/kategorije-opreme/);
 const routes=readFileSync("src/components/AppOrgRoutes.jsx","utf8");
 assert.match(routes,/oprema:<DogadajiOprema\/>/);
 assert.match(routes,/path="\/kategorije-opreme" element=\{mayView\(session,"inventar"\)/);
});

test("Event equipment names remain available without inventory access and survive renames",()=>{
 const id=eventInventoryId("A001");
 const snapshot=equipmentSnapshot([id],eventEquipmentCatalog([{id:"A001",naziv:"Mlaznica",inv:"A001"}]));
 assert.equal(eventEquipmentName({opremaNazivi:snapshot},id),"Mlaznica (A001)");
 assert.deepEqual(equipmentSnapshot([id],[],snapshot),snapshot);
 assert.equal(eventEquipmentName({opremaNazivi:snapshot},id,"Novi naziv"),"Mlaznica (A001)");
});
