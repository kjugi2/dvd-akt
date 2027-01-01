export const DEFAULT_LOCATIONS=["Spremište","Ured","Skladište"];
export const locationKey=(name,vehicleId="")=>name==="Vozila"?"vehicle:"+vehicleId:"place:"+name;
export const assetLocationKey=a=>locationKey(a.lokacija,a.voziloId);
const clean=v=>String(v??"").trim();
export function locationOptions(config=[],vehicles=[],assets=[]){
 const map=new Map();
 function add(name,vehicleId="",positions=[],label=name,id=""){
  const key=locationKey(name,vehicleId),old=map.get(key);
  map.set(key,{key,name,vehicleId,label,id:id||old?.id||"",positions:[...new Set([...(old?.positions||[]),...positions].map(clean).filter(Boolean))]});
 }
 DEFAULT_LOCATIONS.forEach(name=>add(name));
 vehicles.forEach(v=>add("Vozila",v.id,[],v.label));
 config.forEach(c=>{if(c.name==="Vozila"){const v=vehicles.find(v=>v.id===c.vehicleId);if(v)add(c.name,c.vehicleId,c.positions,v.label,c.id);}else if(c.name)add(c.name,"",c.positions,c.name,c.id);});
 assets.forEach(a=>{if(a.lokacija&&(a.lokacija!=="Vozila"||vehicles.some(v=>v.id===a.voziloId)))add(a.lokacija,a.voziloId,[a.podlokacija],map.get(assetLocationKey(a))?.label||a.lokacija);});
 return [...map.values()];
}
export function locationValues(option,position=""){
 if(!option)throw Error("Odaberi lokaciju opreme.");
 return {lokacija:option.name,voziloId:option.vehicleId||"",podlokacija:clean(position)};
}
export function locationPayload(name,vehicleId,positions){
 name=clean(name);const list=[...new Set(positions.map(clean).filter(Boolean))];
 if(!name||name.length>100||list.length>60||list.some(p=>p.length>100)||name==="Vozila"&&!vehicleId)throw Error("Upiši naziv lokacije i najviše 60 podlokacija (do 100 znakova).");
 return {name,vehicleId:name==="Vozila"?vehicleId:"",positions:list};
}
export function normalizeInventoryCode(value){
 const code=clean(value).toUpperCase().replace(/\s+/g,"");
 if(!/^[A-Z0-9][A-Z0-9._-]{0,39}$/.test(code))throw Error("Inventarni broj mora sadržavati 1–40 slova A–Z, brojeva, točaka, crtica ili podvlaka.");
 return code;
}
export function locationChanged(a,b){return ["lokacija","voziloId","podlokacija"].some(k=>clean(a[k])!==clean(b[k]));}
export const numberAliases=a=>[...new Set([a.inv,...(Array.isArray(a.previousInv)?a.previousInv:[])].filter(Boolean).map(v=>String(v).toUpperCase().replace(/\s+/g,"")))];
