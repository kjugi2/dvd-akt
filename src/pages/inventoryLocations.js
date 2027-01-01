export const DEFAULT_LOCATIONS=["Spremište","Ured","Skladište"];
export const DEFAULT_POSITIONS={
 "Spremište":["Ormar 1","Ormar 2","Polica 1","Polica 2","Vješalica","Podna zona"],
 "Ured":["Radni stol","Ormarić","Polica","Ladica","Zid"],
 "Skladište":["Regal 1","Regal 2","Regal 3","Polica 1","Polica 2","Kutija","Podna zona"],
 "Vozila":["Kabina vozača","Kabina posade","L1 – lijevi spremnik 1","L2 – lijevi spremnik 2","L3 – lijevi spremnik 3",
  "D1 – desni spremnik 1","D2 – desni spremnik 2","D3 – desni spremnik 3","Stražnji spremnik","Krov"],
};
const clean=v=>String(v??"").trim();
const fold=v=>clean(v).toLocaleLowerCase("hr");
export const locationKey=(name,vehicleId="")=>name==="Vozila"?"vehicle:"+vehicleId:"place:"+fold(name);
export const locationConfigId=(name,vehicleId="")=>encodeURIComponent(locationKey(name,vehicleId));
export const assetLocationKey=a=>locationKey(a.lokacija,a.voziloId);
export function locationOptions(config=[],vehicles=[],assets=[]){
 const map=new Map(),saved=new Map(config.map(c=>[locationKey(c.name,c.vehicleId),c]));
 function add(name,vehicleId="",positions=[],label=name,definition=null){
  const key=locationKey(name,vehicleId),old=map.get(key);
  map.set(key,{...old,key,name:old?.name||name,vehicleId,label:old?.label||label,id:definition?.id||old?.id||"",
    updatedAt:definition?.updatedAt||old?.updatedAt||null,hidden:definition?.hidden===true,
    positions:[...new Set([...(old?.positions||[]),...positions].map(clean).filter(Boolean))]});
 }
 function initial(name,vehicleId="",label=name){
  const c=saved.get(locationKey(name,vehicleId));
  if(c?.hidden)return;
  add(c?.name||name,vehicleId,c?c.positions||[]:DEFAULT_POSITIONS[name]||[],vehicleId?label:c?.name||label,c);
 }
 DEFAULT_LOCATIONS.forEach(name=>initial(name));
 vehicles.forEach(v=>initial("Vozila",v.id,v.label));
 config.forEach(c=>{if(c.name&&c.name!=="Vozila"&&!c.hidden&&!map.has(locationKey(c.name)))add(c.name,"",c.positions||[],c.name,c);});
 // Never hide equipment because a configuration has been removed. Legacy
 // assignments and concurrent additions are always still reachable.
 assets.forEach(a=>{if(a.lokacija&&(a.lokacija!=="Vozila"||vehicles.some(v=>v.id===a.voziloId))){
  const key=assetLocationKey(a),c=saved.get(key);
  add(c?.name||a.lokacija,a.voziloId,[a.podlokacija],map.get(key)?.label||(a.lokacija==="Vozila"?vehicles.find(v=>v.id===a.voziloId)?.label:a.lokacija),c);
 }});
 return [...map.values()];
}
export function locationValues(option,position=""){
 if(!option)throw Error("Odaberi lokaciju opreme.");
 return {lokacija:option.name,voziloId:option.vehicleId||"",podlokacija:clean(position)};
}
export function locationPayload(name,vehicleId,positions){
 name=clean(name);const list=[...new Set(positions.map(clean).filter(Boolean))];
 if(!name||name.length>100||list.length>60||list.some(p=>p.length>100)||name==="Vozila"&&!vehicleId||name!=="Vozila"&&fold(name)==="vozila")throw Error("Upiši naziv lokacije i najviše 60 podlokacija (do 100 znakova). Naziv Vozila je rezerviran.");
 return {name,vehicleId:name==="Vozila"?vehicleId:"",positions:list};
}
// Each editor row remembers the original position independently of its new
// label. A deleted occupied position moves its equipment to no position.
export function locationEditPlan(original,name,vehicleId,rows,assets=[]){
 const positions=rows.map(r=>clean(r.name));
 if(positions.some(p=>!p))throw Error("Upiši naziv svake pozicije ili ukloni prazan redak.");
 if(new Set(positions.map(fold)).size!==positions.length)throw Error("Pozicija s tim nazivom već postoji.");
 const values=locationPayload(name,vehicleId,positions);
 if(original?.vehicleId && (values.name!=="Vozila"||values.vehicleId!==original.vehicleId))throw Error("Naziv vozila mijenja se u modulu Vozila.");
 const beforePositions=original?.positions||[];
 const remap=new Map();
 for(const row of rows){
  // Removing and re-adding the same name is a no-op for existing gear.
  const source=row.original??beforePositions.find(p=>fold(p)===fold(row.name));
  if(source==null)continue;
  if(!beforePositions.includes(source)||remap.has(source))throw Error("Pozicije su se promijenile. Ponovno otvori uređivanje.");
  const target=clean(row.name);
  // Prevent a rename colliding with an existing position even if another row
  // is being removed. Separate edits avoid an accidental merge/swap of gear.
  if(beforePositions.some(p=>p!==source&&fold(p)===fold(target)))throw Error("Za preimenovanje odaberi novi, jedinstveni naziv pozicije.");
  remap.set(source,target);
 }
 const removed=beforePositions.filter(p=>!remap.has(p));
 const moves=[];
 if(original)for(const asset of assets){
  if(assetLocationKey(asset)!==original.key)continue;
  const from=locationValues({name:asset.lokacija,vehicleId:asset.voziloId},asset.podlokacija);
  // Keep a newly assigned position if it was not present when editor opened.
  if(from.podlokacija&&!beforePositions.includes(from.podlokacija))throw Error("Dodana je nova pozicija. Ponovno otvori uređivanje.");
  const target=from.podlokacija?(remap.get(from.podlokacija)||""):"";
  const to=locationValues(values,target);
  if(locationChanged(from,to))moves.push({id:asset.id,from,to,updatedAt:asset.updatedAt});
 }
 return {values,moves,removed};
}
export function normalizeInventoryCode(value){
 const code=clean(value).toUpperCase().replace(/\s+/g,"");
 if(!/^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(code))throw Error("Inventarni broj mora sadržavati 1–40 slova A–Z, brojeva, točaka, crtica ili podvlaka.");
 return code;
}
export function locationChanged(a,b){return ["lokacija","voziloId","podlokacija"].some(k=>clean(a[k])!==clean(b[k]));}
export const numberAliases=a=>[...new Set([a.inv,...(Array.isArray(a.previousInv)?a.previousInv:[])].filter(Boolean).map(v=>String(v).toUpperCase().replace(/\s+/g,"")))];
