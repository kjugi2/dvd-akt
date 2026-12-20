import {normalizeCalendarDate,deadlineStatus} from "./calendarDates.js";

export const cleanName=v=>String(v??"").trim().replace(/\s+/g," ");
export const catalogKey=v=>cleanName(v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export const nameSort=(a,b)=>String(a.naziv??"").localeCompare(String(b.naziv??""),"hr");
export const matches=(query,...values)=>catalogKey(values.join(" ")).includes(catalogKey(query));
export function references(events){
  const equipment=new Map(),categories=new Map(),activities=new Map();
  const add=(map,id)=>{if(typeof id==="string"&&id)map.set(id,(map.get(id)||0)+1);};
  for(const event of events){
    const ids=new Set((Array.isArray(event.oprema)?event.oprema:[]).map(v=>typeof v==="string"?v:v?.id));
    ids.forEach(id=>add(equipment,id));
    add(categories,event.aktivnostKategorijaId);add(activities,event.aktivnostId);
  }
  return {equipment,categories,activities};
}
export function activityGroups(categories,activities){
  const groups=categories.slice().sort(nameSort).map(category=>({...category,items:activities.filter(a=>a.kategorijaId===category.id).sort(nameSort)}));
  const uncategorized=activities.filter(a=>!categories.some(c=>c.id===a.kategorijaId)).sort(nameSort);
  if(uncategorized.length)groups.push({id:null,naziv:"Bez dostupne kategorije",items:uncategorized});
  return groups;
}
export function uniqueNames(value){
  const seen=new Set();
  return String(value??"").split(/\r?\n/).map(cleanName).filter(name=>{const key=catalogKey(name);if(!key||seen.has(key))return false;seen.add(key);return true;});
}
export const TYPES={APARAT:"Vatrogasni aparat",IA_KOMPLET:"Izolacijski aparat – komplet",IA_NOSAC:"Nosač za IA",IA_MASKA:"Maska za IA",IA_AUTOMAT:"Plućni automat",IA_BOCA:"Boca za IA",OSTALO:"Ostalo"};
export const ALL_TYPES=Object.values(TYPES);
export const GROUP_ORDER=["Vatrogasni aparati","Izolacijska oprema (IA)","Ostalo"];
export function groupForType(type){return type===TYPES.APARAT?GROUP_ORDER[0]:ALL_TYPES.slice(1,6).includes(type)?GROUP_ORDER[1]:GROUP_ORDER[2];}
const decimal=v=>String(v??"").trim().replace(",",".");
function suffix(d){
  if(d.vrsta===TYPES.APARAT)return " ("+(d.aparatTip&&d.aparatKg?d.aparatTip+"-"+decimal(d.aparatKg):d.aparatTip?d.aparatTip+"-?":"Aparat")+")";
  if(d.vrsta===TYPES.IA_BOCA)return " ("+(d.bocaTip==="celicna"?"čelična":d.bocaTip)+", "+(decimal(d.bocaVolumenL)||"?")+"L)";
  return "";
}
export function atestName(d){return (cleanName(d.nazivRaw)||d.vrsta||"Oprema")+suffix(d);}
export function atestDraft(row=null,today=new Date()){
  const d={vrsta:row?.vrsta||TYPES.APARAT,nazivRaw:row?.nazivRaw??"",proizvodac:row?.proizvodac??"",godinaProizvodnje:String(row?.godinaProizvodnje??""),serijskiBroj:row?.serijskiBroj??"",atestDatumYMD:normalizeCalendarDate(row?row.atestDatumYMD:today),vrijediDoYMD:normalizeCalendarDate(row?.vrijediDoYMD),aparatTip:row?.aparatTip||"S",aparatKg:String(row?.aparatKg??""),bocaTip:row?.bocaTip||"kompozitna",bocaVolumenL:String(row?.bocaVolumenL??"")};
  if(row&&row.nazivRaw==null){const end=suffix(d),name=String(row.naziv||"");d.nazivRaw=end&&name.endsWith(end)?name.slice(0,-end.length):name;}
  return d;
}
export function atestPayload(d,original=null){
  const positive=v=>/^\d+(?:\.\d+)?$/.test(decimal(v))&&Number(decimal(v))>0;
  if(d.vrsta===TYPES.APARAT&&(!d.aparatTip||!positive(d.aparatKg)))throw new Error("Unesi tip i pozitivnu kilažu aparata.");
  if(d.vrsta===TYPES.IA_BOCA&&(!d.bocaTip||!positive(d.bocaVolumenL)))throw new Error("Unesi tip i pozitivan volumen boce.");
  for(const key of ["atestDatumYMD","vrijediDoYMD"])if(d[key]&&!normalizeCalendarDate(d[key]))throw new Error("Provjeri unesene datume.");
  if(d.atestDatumYMD&&d.vrijediDoYMD&&d.vrijediDoYMD<d.atestDatumYMD)throw new Error("Datum valjanosti ne može biti prije datuma atesta.");
  const p={vrsta:d.vrsta,kategorija:original?.vrsta===d.vrsta&&original.kategorija?original.kategorija:groupForType(d.vrsta),naziv:atestName(d),nazivRaw:cleanName(d.nazivRaw),proizvodac:cleanName(d.proizvodac),godinaProizvodnje:cleanName(d.godinaProizvodnje),serijskiBroj:cleanName(d.serijskiBroj),atestDatumYMD:d.atestDatumYMD,vrijediDoYMD:d.vrijediDoYMD,aparatTip:d.vrsta===TYPES.APARAT?d.aparatTip:"",aparatKg:d.vrsta===TYPES.APARAT?decimal(d.aparatKg):"",bocaTip:d.vrsta===TYPES.IA_BOCA?d.bocaTip:"",bocaVolumenL:d.vrsta===TYPES.IA_BOCA?decimal(d.bocaVolumenL):""};
  // Ne briši stare neprepoznate datume bez izričite zamjene.
  for(const key of ["atestDatumYMD","vrijediDoYMD"])if(original?.[key]&&!normalizeCalendarDate(original[key])&&!d[key])delete p[key];
  return p;
}
export function atestRows(rows,today=new Date()){
  const priority={expired:0,soon:1,valid:2,missing:3};
  return rows.map(a=>({...a,vrsta:a.vrsta||TYPES.OSTALO,kategorija:a.kategorija||groupForType(a.vrsta),status:deadlineStatus(a.vrijediDoYMD,today)})).sort((a,b)=>priority[a.status.code]-priority[b.status.code]||(a.status.days??Infinity)-(b.status.days??Infinity)||nameSort(a,b));
}
