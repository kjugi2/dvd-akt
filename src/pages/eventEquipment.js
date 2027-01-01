// Stable inventory identities are namespaced to preserve IDs in old events.
export const eventInventoryId=id=>"inventar:"+id;
export function eventEquipmentCatalog(assets=[],legacy=[]){
 const current=assets.filter(a=>!a.removedAt&&a.id&&typeof a.naziv==="string"&&a.naziv.trim()).map(a=>({
   id:eventInventoryId(a.id),naziv:a.naziv.trim()+(a.inv?" ("+a.inv+")":""),
   search:[a.naziv,a.inv,a.kategorija,...(Array.isArray(a.previousInv)?a.previousInv:[])].filter(Boolean).join(" "),
   selectable:a.status!=="Rashodovano"
 }));
 const history=legacy.filter(a=>a.id&&typeof a.naziv==="string"&&a.naziv.trim()).map(a=>({id:a.id,naziv:a.naziv.trim(),selectable:false}));
 return [...current,...history];
}
export function equipmentOptions(rows,query,selected=[]){
 const q=String(query||"").trim().toLocaleLowerCase("hr");
 return rows.filter(a=>a.selectable&&!selected.includes(a.id)&&(!q||a.search.toLocaleLowerCase("hr").includes(q)))
   .sort((a,b)=>a.naziv.localeCompare(b.naziv,"hr",{numeric:true}));
}

// Event snapshots keep recorded names readable even when the viewer cannot
// read inventory or the equipment is later renamed. The stable ID is retained.
export function equipmentSnapshot(ids,catalog,previous={}){
 const live=new Map(catalog.map(row=>[row.id,row.naziv]));
 return Object.fromEntries(ids.flatMap(id=>{const name=(typeof previous?.[id]==="string"&&previous[id])||live.get(id);return name?[[id,name]]:[];}));
}
export function eventEquipmentName(event,id,liveName){
 const recorded=event?.opremaNazivi?.[id];
 return typeof recorded==="string"&&recorded?recorded:liveName||"";
}
