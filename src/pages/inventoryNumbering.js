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
export function normalizeNumberingSettings(value={}){
 return Object.fromEntries(Object.entries(DEFAULT_INVENTORY_PREFIXES).map(([category,fallback])=>[category,valid(value?.[category])?value[category]:fallback]));
}
export function validateNumberingSettings(value){
 if(!value||typeof value!=="object"||Object.keys(value).length!==Object.keys(DEFAULT_INVENTORY_PREFIXES).length||
  Object.keys(value).some(k=>!Object.hasOwn(DEFAULT_INVENTORY_PREFIXES,k)))throw Error("Postavi prefiks za svaku kategoriju.");
 return Object.fromEntries(Object.keys(DEFAULT_INVENTORY_PREFIXES).map(category=>[category,normalizePrefix(value[category])]));
}
export function inventorySeries(category,prefixes={}){
 if(!Object.hasOwn(DEFAULT_INVENTORY_PREFIXES,category))throw Error("Odaberi kategoriju opreme.");
 const prefix=normalizeNumberingSettings(prefixes)[category];
 return {prefix,key:prefix||NUMERIC_COUNTER};
}
export function formatInventoryNumber(prefix,sequence){
 if(!valid(prefix)||!Number.isSafeInteger(sequence)||sequence<1)throw Error("Neispravan inventarni broj.");
 return prefix+String(sequence).padStart(3,"0");
}
export function nextInventoryNumber(category,counters={},prefixes={}){
 if(!Object.hasOwn(DEFAULT_INVENTORY_PREFIXES,category))return "";
 const {prefix,key}=inventorySeries(category,prefixes);
 return formatInventoryNumber(prefix,(counters[key]||0)+1);
}
