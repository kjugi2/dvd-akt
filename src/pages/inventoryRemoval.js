import {numberAliases} from "./inventoryLocations.js";

export const INVENTORY_REMOVAL_SOURCES=["inventar","skladiste","kontrolnaKnjiga","posudbe","zaduzenja","dogadaji","preglediVozila","gorivo","osobnaOpremaZapisi"];
export const activeInventoryRows=(rows=[])=>rows.filter(row=>!row.removedAt);
const normalized=value=>String(value??"").toUpperCase().replace(/\s+/g,"");
export function assertInventoryRemovable(asset,data){
 if(!asset||asset.removedAt)throw Error("Stavka više nije u popisu opreme.");
 if(asset.status==="Zaduženo"||asset.operativniKvarovi?.length)throw Error("Oprema ima zaduženje ili povijest kvarova. Uredi stavku ili evidentiraj rashodovanje.");
 const aliases=new Set(numberAliases(asset));
 const matches=row=>[row.inventarId,row.assetId].includes(asset.id)||[row.inv,row.inventarniBroj,row.oznaka].some(n=>aliases.has(normalized(n)));
 const linkedStock=(data.skladiste||[]).filter(matches);
 const hasLinks=linkedStock.length||(data.kontrolnaKnjiga||[]).some(matches)||
  ["posudbe","zaduzenja"].some(k=>(data[k]||[]).some(r=>matches(r)||linkedStock.some(s=>s.id===r.artikalId)))||
  (data.dogadaji||[]).some(r=>Array.isArray(r.oprema)&&r.oprema.includes("inventar:"+asset.id))||
  (data.preglediVozila||[]).some(r=>Array.isArray(r.items)&&r.items.some(matches))||
  (data.gorivo||[]).some(r=>r.kind==="equipment"&&r.targetId===asset.id)||
  (data.osobnaOpremaZapisi||[]).some(matches);
 if(hasLinks)throw Error("Oprema je povezana s drugim evidencijama. Ne može se obrisati kao pogrešan unos; ispravi podatke ili evidentiraj rashodovanje.");
}
