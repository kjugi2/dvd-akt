// Jedinstveni zadani prefiksi. Prilagodba je po društvu, a brojač po prefiksu.
export const DEFAULT_INVENTORY_PREFIXES=Object.freeze({
 "Armature":"A","Cijevi":"C","Agregati":"AG","Motorne pile":"MP",
 "Pjenilo":"P","Gorivo i mazivo":"GM","Osobna zaštitna oprema":"OZO",
 "Ostala oprema":"OO","Informatička oprema":"IO","Baterije i punjači":"BP","Alati":"AL",
});
// Firestore reserves identifiers of the form __.*__. This key is outside
// the user prefix alphabet but is a valid document ID.
export const NUMERIC_COUNTER="numeric-series";
const valid=v=>typeof v==="string"&&/^(?:[A-Z]{1,8}-?)?$/.test(v);
export function normalizePrefix(value){
 if(typeof value!=="string")throw Error("Prefiks mora biti tekst.");
 const prefix=value.trim().toUpperCase();
 if(!valid(prefix))throw Error("Upiši do 8 slova A–Z, po želji crticu na kraju, ili ostavi prazno za samo brojeve.");
 return prefix;
}
export function normalizeCategoryName(value){
 if(typeof value!=="string")throw Error("Naziv kategorije mora biti tekst.");
 const name=value.trim().replace(/\s+/g," ");
 if(!name||name.length>80||/[<>\u0000-\u001f]/.test(name)||["__proto__","prototype","constructor"].includes(name))throw Error("Upiši naziv kategorije (do 80 znakova).");
 return name;
}
export function normalizeNumberingSettings(value={}){
 const defaults=Object.entries(DEFAULT_INVENTORY_PREFIXES).map(([category,fallback])=>[category,valid(value?.[category])?value[category]:fallback]);
 const custom=Object.entries(value||{}).filter(([category,prefix])=>{
  try{return !Object.hasOwn(DEFAULT_INVENTORY_PREFIXES,category)&&normalizeCategoryName(category)===category&&valid(prefix);}catch{return false;}
 });
 return Object.fromEntries([...defaults,...custom]);
}
export function validateNumberingSettings(value){
 if(!value||typeof value!=="object"||Object.keys(value).length>100||
  Object.keys(DEFAULT_INVENTORY_PREFIXES).some(k=>!Object.hasOwn(value,k)))throw Error("Postavi prefiks za svaku kategoriju.");
 return Object.fromEntries(Object.entries(value).map(([category,prefix])=>{
  if(normalizeCategoryName(category)!==category)throw Error("Neispravan naziv kategorije.");
  return [category,normalizePrefix(prefix)];
 }));
}
export function normalizeHiddenCategories(hidden,prefixes){
 return [...new Set((Array.isArray(hidden)?hidden:[]).filter(k=>Object.hasOwn(prefixes,k)))];
}
export const activeInventoryCategories=settings=>Object.keys(settings.prefixes).filter(k=>!settings.hidden?.includes(k));
export function validateCategorySettings(prefixes,hidden=[]){
 const values=validateNumberingSettings(prefixes);
 if(!Array.isArray(hidden)||hidden.some(k=>!Object.hasOwn(values,k)))throw Error("Neispravne skrivene kategorije.");
 const retired=normalizeHiddenCategories(hidden,values);
 if(!Object.keys(values).some(k=>!retired.includes(k)))throw Error("Mora ostati najmanje jedna aktivna kategorija.");
 return {prefixes:values,hidden:retired};
}
export function categoryPlan(settings,action,name,target,prefix=""){
 const values={...settings.prefixes},hidden=[...(settings.hidden||[])];
 const has=name=>Object.hasOwn(values,name);
 const exists=name=>Object.keys(values).some(k=>k.toLocaleLowerCase("hr")===name.toLocaleLowerCase("hr"));
 const active=name=>has(name)&&!hidden.includes(name);
 let moveTo="";
 if(action==="add"||action==="rename"){
  const next=normalizeCategoryName(target);
  if(exists(next))throw Error("Kategorija s tim nazivom već postoji.");
  values[next]=normalizePrefix(action==="rename"?values[name]:prefix);
  if(action==="rename"){if(!active(name))throw Error("Odaberi aktivnu kategoriju.");hidden.push(name);moveTo=next;}
 }else if(action==="hide"){
  if(!active(name))throw Error("Kategorija više nije aktivna.");
  if(target&&(!active(target)||name===target))throw Error("Odaberi drugu aktivnu kategoriju.");
  hidden.push(name);moveTo=target||"";
 }else if(action==="restore"){
  if(!has(name)||!hidden.includes(name))throw Error("Kategorija nije skrivena.");
  hidden.splice(hidden.indexOf(name),1);
 }else if(action==="move"){
  if(!has(name)||!hidden.includes(name)||!active(target)||name===target)throw Error("Odaberi drugu aktivnu kategoriju.");
  moveTo=target;
 }else throw Error("Nepoznata izmjena kategorije.");
 return {...validateCategorySettings(values,hidden),moveTo};
}
export function inventorySeries(category,prefixes={}){
 const configured=normalizeNumberingSettings(prefixes);
 if(!Object.hasOwn(configured,category))throw Error("Odaberi kategoriju opreme.");
 const prefix=configured[category];
 return {prefix,key:prefix||NUMERIC_COUNTER};
}
export function formatInventoryNumber(prefix,sequence){
 if(!valid(prefix)||!Number.isSafeInteger(sequence)||sequence<1)throw Error("Neispravan inventarni broj.");
 return prefix+String(sequence).padStart(3,"0");
}
export function nextInventoryNumber(category,counters={},prefixes={}){
 if(!Object.hasOwn(normalizeNumberingSettings(prefixes),category))return "";
 const {prefix,key}=inventorySeries(category,prefixes);
 return formatInventoryNumber(prefix,(counters[key]||0)+1);
}
