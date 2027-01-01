// Names are learned from the currently authorized DVD's inventory, not from a
// separate global catalogue. Only the reusable name/category pair is retained.
export const DEFAULT_EQUIPMENT_CATEGORY = "Ostala oprema";

export function normalizeEquipmentName(value) {
  return typeof value === "string" ? value.trim().toLocaleLowerCase("hr")
    .normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/\s+/g, " ") : "";
}

const displayName = value => typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
const collate = (a,b) => a.localeCompare(b,"hr",{numeric:true,sensitivity:"base"});
const words = value => value.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

export function equipmentNameCatalog(items, categories) {
  const valid = new Set(categories);
  const groups = new Map();
  for (const item of items) {
    const name = displayName(item?.naziv), normalized = normalizeEquipmentName(name);
    if (!normalized) continue;
    const category = valid.has(item.kategorija) ? item.kategorija : "";
    const key = JSON.stringify([normalized,category]);
    const entry = groups.get(key) || {normalized,category,count:0,variants:new Map()};
    entry.count++;
    entry.variants.set(name,(entry.variants.get(name)||0)+1);
    groups.set(key,entry);
  }
  return [...groups.values()].map(({variants,...entry}) => ({
    ...entry,
    name:[...variants].sort((a,b)=>b[1]-a[1]||collate(a[0],b[0])||a[0].localeCompare(b[0],"hr"))[0][0]
  }));
}

export function matchEquipmentNames(catalog, value) {
  const query = normalizeEquipmentName(value), tokens = words(query);
  if (query.length < 2 || !tokens.length) return [];
  return catalog.flatMap(entry=>{
    const rank = entry.normalized===query ? 0 : entry.normalized.startsWith(query) ? 1 :
      tokens.every(token=>words(entry.normalized).some(word=>word.startsWith(token))) ? 2 : -1;
    return rank<0?[]:[{...entry,rank}];
  }).sort((a,b)=>a.rank-b.rank||b.count-a.count||collate(a.name,b.name)||collate(a.category,b.category));
}

export function inferredEquipmentCategory(catalog, value) {
  const matches = matchEquipmentNames(catalog,value);
  // An exact saved name takes precedence over a longer name. Otherwise infer
  // only when all known matching categories agree (including hidden results).
  const exact = matches.filter(entry=>entry.rank===0);
  const categories = new Set((exact.length?exact:matches).map(entry=>entry.category).filter(Boolean));
  return categories.size===1?[...categories][0]:"";
}

export function updateEquipmentName(draft, value, catalog, manualCategory=false, selected=null) {
  const category = selected?.category || (manualCategory?draft.kategorija:inferredEquipmentCategory(catalog,value)||DEFAULT_EQUIPMENT_CATEGORY);
  return {...draft,naziv:value,kategorija:category};
}
