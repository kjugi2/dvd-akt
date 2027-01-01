import {numberAliases,locationKey} from "./inventoryLocations.js";
import { SITE_ORIGIN, LEGACY_ORIGIN } from "../constants/site.js";
import {equipmentGroups} from "./operativaUtils.js";
import {assetLocation,stockRows,normalizeInv,allReservations,equipmentCatalog,rowSearch,activeLoan,loanItemKey,inventoryNumber,vehicleName} from "./evidencijaUtils.js";
export const DIRECTORY_SOURCES=["inventar","skladiste","kontrolnaKnjiga","posudbe","zaduzenja","vozila","inventarLokacije","inventarPostavke","inventarBrojaci"];
export const SOURCE_NAMES={inventar:"Inventura",skladiste:"Ručna zaliha",kontrolnaKnjiga:"Kontrolna knjiga"};
export const FT_ORIGIN=SITE_ORIGIN;
export function directoryRows(data,readyBy={}){
 const assets=data.inventar||[],stock=stockRows(data.skladiste),controls=data.kontrolnaKnjiga||[];
 const reservations=allReservations(data.zaduzenja||[],data.posudbe||[]);
 const catalog=equipmentCatalog(assets,stock,reservations,"",controls);
 const availabilityReady=["inventar","skladiste","kontrolnaKnjiga","posudbe","zaduzenja"].every(k=>readyBy[k]);
 return equipmentGroups(assets,stock,controls).map(g=>{
   const row=g.primary.row,asset=g.sources.find(s=>s.module==="inventar")?.row,manual=g.sources.find(s=>s.module==="skladiste")?.row;
   const ctl=g.sources.filter(s=>s.module==="kontrolnaKnjiga").map(s=>s.row);
   const item=catalog.find(c=>c.id===(asset||manual)?.id&&c.source===(asset?"inventory":"manual"));
   const matches=r=>g.number&&loanItemKey(r,stock,assets)==="inv:"+g.number;
   const loans=(data.posudbe||[]).filter(matches),assignments=(data.zaduzenja||[]).filter(matches);
   const work=ctl.flatMap(c=>(c.unosi||[]).map((w,i)=>({...w,key:c.id+":"+(w.id||i)}))).sort((a,b)=>String(b.datumYMD||"").localeCompare(String(a.datumYMD||"")));
   return {...g,id:g.key,asset,manual,controls:ctl,item,work,loans,assignments,
     category:row.kategorija||ctl.find(c=>c.kategorija)?.kategorija||"Bez kategorije",
     location:assetLocation(row,data.vozila||[])||"—",quantity:asset?.kolicina??manual?.ukupno??null,unit:asset?.jedinica||manual?.jedinica||"",
     available:availabilityReady&&item?Math.max(0,item.available):null,
     status:row.status==="Rashodovano"?"Rashodovano":g.blocked?"Neispravno / servis":loans.some(activeLoan)?"Posuđeno":assignments.some(activeLoan)?"Zaduženo":row.status||row.stanje||"Nije evidentirano"};
 }).sort((a,b)=>a.name.localeCompare(b.name,"hr")||a.number.localeCompare(b.number,"hr",{numeric:true}));
}
// Key by actual vehicle ID rather than its name, so similarly named vehicles remain distinct.
export function directoryLocationKey(row){
 const source=row.primary.row;
 if(source.voziloId&&(source.lokacija==="Vozila"||!row.asset))return "vehicle:"+source.voziloId;
 return locationKey(source.lokacija||"");
}
export function directoryLocationOptions(rows,vehicles=[]){
 const map=new Map();
 for(const v of vehicles)map.set("vehicle:"+v.id,vehicleName(v));
 for(const row of rows){
  const key=directoryLocationKey(row);
  if(!map.has(key))map.set(key,key.startsWith("vehicle:")?"Vozilo nije dostupno":row.primary.row.lokacija||"Bez lokacije");
 }
 return [...map].map(([value,label])=>({value,label})).sort((a,b)=>a.label.localeCompare(b.label,"hr")||a.value.localeCompare(b.value));
}
export function filterDirectoryLocation(rows,location){
 return rows.filter(row=>!location||(location==="vehicles"?directoryLocationKey(row).startsWith("vehicle:"):directoryLocationKey(row)===location));
}
export const searchDirectory=(rows,q)=>rows.filter(r=>rowSearch(q,[r.name,r.number,r.category,r.location,...(r.asset?numberAliases(r.asset):[]),...r.sources.flatMap(s=>[s.row.naziv,s.row.serijski,s.row.serijskiBroj,s.row.model,s.row.proizvodac])]));
export const findDirectoryNumber=(rows,number)=>rows.find(r=>r.number&&(r.number===normalizeInv(number)||r.asset&&numberAliases(r.asset).includes(normalizeInv(number))));
export const findDirectoryAsset=(rows,id)=>rows.find(r=>r.sources.some(s=>s.module==="inventar"&&s.row.id===id));
export const labelCount=r=>["kom","par","komplet"].includes(r.unit)&&Number.isSafeInteger(Number(r.quantity))&&Number(r.quantity)>1?Number(r.quantity):1;
export const validUnit=(r,n)=>/^[1-9]\d*$/.test(String(n||""))&&Number(n)<=labelCount(r)&&labelCount(r)>1;
export function directoryQRLink(orgId,number,unit=null,assetId=null){
 if(assetId){
   if(!orgId||String(orgId).includes("/")||/[\/\\]/.test(assetId))throw Error("Neispravan identifikator opreme.");
   return FT_ORIGIN+"/#/app/"+encodeURIComponent(orgId)+"/popis-opreme?"+new URLSearchParams({oprema:assetId,...(unit?{komad:String(unit)}:{})});
 }
 if(!orgId||!normalizeInv(number)||String(orgId).includes("/"))throw Error("Nedostaje inventarni broj.");
 return FT_ORIGIN+"/#/app/"+encodeURIComponent(orgId)+"/popis-opreme?"+new URLSearchParams({broj:normalizeInv(number),...(unit?{komad:String(unit)}:{})});
}
export function parseEquipmentScan(input,orgId,origin=FT_ORIGIN){
 const value=String(input||"").trim();
 if(!value||value.length>2048)throw Error("QR kod nije valjan.");
 if(!/^[a-z][a-z\d+.-]*:|^\/\//i.test(value)){
   if(/[/?#\\]/.test(value))throw Error("Nepoznata QR oznaka.");
   return {broj:normalizeInv(value)};
 }
 let url;try{url=new URL(value);}catch{throw Error("QR poveznica nije valjana.");}
 if(![FT_ORIGIN,LEGACY_ORIGIN,origin].includes(url.origin)||url.username||url.password||url.pathname!=="/")throw Error("Ovo nije FireTrack QR kod opreme.");
 const match=/^#\/app\/([^/?]+)\/(popis-opreme|qr-oprema)\?(.+)$/.exec(url.hash);
 if(!match)throw Error("QR kod nije poveznica na opremu.");
 if(decodeURIComponent(match[1])!==orgId)throw Error("Oprema pripada drugom DVD-u.");
 const params=new URLSearchParams(match[3]),unit=params.get("komad");
 const key=match[2]==="qr-oprema"||params.has("oprema")?"oprema":"broj",id=params.get(key);
 if(params.has("oprema")&&params.has("broj"))throw Error("QR kod ima dvije oznake opreme.");
 if(!id||/[\/\\]/.test(id)||params.getAll(key).length!==1)throw Error("QR kod ne sadrži valjanu oznaku opreme.");
 return {[key]:key==="broj"?normalizeInv(id):id,...(unit&&/^[1-9]\d*$/.test(unit)?{komad:unit}:{})};
}
