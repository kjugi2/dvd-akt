import {eventEquipmentName} from "./eventEquipment.js";
// Izračuni prikaza; ne mijenjaju postojeće Firestore zapise.
export const foldText = (value) => String(value ?? "").toLocaleLowerCase("hr")
  .normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/đ/g, "d").trim();

export const HOUSE_ENTRY_CATEGORY_ID="__firetrack_house_entry";
export const HOUSE_ENTRY_CATEGORY_NAME="Ulazak u vatrogasni dom";
export const isHouseEntryCategory=(category={})=>category.id===HOUSE_ENTRY_CATEGORY_ID||foldText(category.naziv)===foldText(HOUSE_ENTRY_CATEGORY_NAME);
export function withHouseEntryCategory(categories=[]){
  if(categories.some(c=>isHouseEntryCategory(c)))return categories;
  return [...categories,{id:HOUSE_ENTRY_CATEGORY_ID,naziv:HOUSE_ENTRY_CATEGORY_NAME,vrstaDogadaja:"houseEntry",builtin:true}];
}
export const INTERVENTION_KINDS=[["real","Prava intervencija"],["internal","Interna intervencija"]];
export const interventionKind=event=>INTERVENTION_KINDS.some(([id])=>id===event?.intervencijaVrsta)?event.intervencijaVrsta:"";
export const interventionKindLabel=event=>INTERVENTION_KINDS.find(([id])=>id===interventionKind(event))?.[1]||"Nije označeno";
export function eventExtraFields(group,houseEntry,{brojDojavnice="",intervencijaVrsta="",razlogUlaska=""}={}){
  const number=String(brojDojavnice).trim(),reason=String(razlogUlaska).trim();
  if(group==="intervention"&&(number.length>100||intervencijaVrsta&&!INTERVENTION_KINDS.some(([id])=>id===intervencijaVrsta)))throw Error("Provjeri broj dojavnice i oznaku intervencije.");
  if(houseEntry&&(!reason||reason.length>1000))throw Error("Upiši razlog ulaska u vatrogasni dom (do 1000 znakova).");
  return {brojDojavnice:group==="intervention"?number:"",intervencijaVrsta:group==="intervention"?intervencijaVrsta:"",razlogUlaska:houseEntry?reason:""};
}
export function interventionBreakdown(events,categories=[],activities=[]){
  const counts={real:0,internal:0,unmarked:0};
  for(const event of events)if(eventGroup(event,categories,activities)==="intervention")counts[interventionKind(event)||"unmarked"]++;
  return counts;
}
export const EVENT_GROUPS=[["intervention","Intervencija"],["activity","Ostala aktivnost"],["training","Vježba"],["youth","Podmladak / mladež"],["houseEntry",HOUSE_ENTRY_CATEGORY_NAME]];
export const eventGroupLabel=key=>EVENT_GROUPS.find(([id])=>id===key)?.[1]||"Aktivnost";
const trainingText=value=>/\b(vjezb|uvjezb|osposoblj|obuk|usavrsav)/.test(foldText(value));
export function categoryGroup(category={}){
  const explicit=category.vrstaDogadaja;
  if(explicit&&explicit!=="activity"&&EVENT_GROUPS.some(([id])=>id===explicit))return explicit;
  if(isHouseEntryCategory(category))return "houseEntry";
  const text=foldText(category.naziv);
  if(!explicit&&/\bintervenc/.test(text)&&!trainingText(text))return "intervention";
  if(!explicit&&/\b(podmla|mladez|djece|djeca|djecj|djecu)/.test(text))return "youth";
  if(trainingText(text))return "training";
  return "activity";
}
export function eventGroup(event={},categories=[],activities=[]){
  if(event.interventionLock?.locked===true)return "intervention";
  const explicit=event.vrstaDogadaja;
  if(explicit&&EVENT_GROUPS.some(([id])=>id===explicit)&&(explicit!=="activity"||event.vrstaDogadajaVersion===2))return explicit;
  const cat=categories.find(c=>c.id===event.aktivnostKategorijaId);
  const a=activities.find(r=>r.id===event.aktivnostId);
  if(event.razlogUlaska||isHouseEntryCategory({id:event.aktivnostKategorijaId,naziv:event.aktivnostKategorijaNaziv})||isHouseEntryCategory(cat)||isHouseEntryCategory({naziv:event.aktivnostNaziv||event.tip}))return "houseEntry";
  // Stari događaji i kategorije vježbi ranije su pripadali ostalim aktivnostima.
  if(explicit==="activity"){
    if(categoryGroup(cat)==="training"||trainingText([event.aktivnostKategorijaNaziv,a?.naziv,event.aktivnostNaziv,event.tip].join(" ")))return "training";
    return "activity";
  }
  if(cat?.vrstaDogadaja)return categoryGroup(cat);
  return categoryGroup({naziv:[cat?.naziv||event.aktivnostKategorijaNaziv,a?.naziv||event.aktivnostNaziv,event.tip,event.vrsta,event.category].filter(Boolean).join(" ")});
}

export const eventDate = (value) => {
  if (!value) return null;
  const d = value?.toDate ? value.toDate() : new Date(value);
  return Number.isFinite(d.getTime()) ? d : null;
};
export const eventDuration = (event) => {
  const start = eventDate(event.pocetak), end = eventDate(event.kraj);
  return start && end ? Math.max(0, Math.floor((end - start) / 60000)) : 0;
};
export const memberIds = (event) => [...new Set([
  ...(Array.isArray(event.clanovi) ? event.clanovi.map(c => typeof c === "object" ? c?.id : c) : []),
  ...(Array.isArray(event.clanSudjelovanje) ? event.clanSudjelovanje.map(c => c?.id) : []),
].filter(Boolean))];

export function memberTimeMap(event) {
  const minutes=new Map();
  for(const row of Array.isArray(event.clanSudjelovanje)?event.clanSudjelovanje:[]) {
    if(!row?.id||row.minutes==null||row.minutes==="")continue;
    const n=Number(row.minutes);
    if(Number.isFinite(n)&&n>=0)minutes.set(row.id,n);
  }
  return minutes;
}
export const memberMinutes = event => [...memberTimeMap(event).values()].reduce((sum,n)=>sum+n,0);

export function durationLabel(minutes) {
  const n = Math.round(Math.max(0, Number(minutes) || 0));
  return `${Math.floor(n / 60)} h ${String(n % 60).padStart(2, "0")} min`;
}

export const categoryKey = (event) => event.aktivnostKategorijaId
  ? "id:" + event.aktivnostKategorijaId
  : event.aktivnostKategorijaNaziv ? "name:" + event.aktivnostKategorijaNaziv : "none";

export const categoryName = (event, categories = []) =>
  categories.find(c => c.id === event.aktivnostKategorijaId)?.naziv || event.aktivnostKategorijaNaziv || "Bez kategorije";

export function categoryOptions(events, categories) {
  const options = new Map(categories.map(c => ["id:" + c.id, c.naziv]));
  for (const event of events) options.set(categoryKey(event), categoryName(event, categories));
  return [...options].map(([value,label]) => ({value,label})).sort((a,b) => a.label.localeCompare(b.label,"hr"));
}

export function filterEvents(events, {query="", year="", month="", category="", sort="newest", vehicleId="", group="", interventionType=""}, lookups = {}) {
  const term = foldText(query);
  const names = lookups.members || new Map();
  const cars = lookups.vehicles || new Map();
  const equipment = lookups.equipment || new Map();
  const cats = lookups.categories || [];
  const activities=lookups.activities||[];
  const result = events.filter(event => {
    const date = eventDate(event.pocetak);
    if(group&&eventGroup(event,cats,activities)!==group)return false;
    if(interventionType&&(eventGroup(event,cats,activities)!=="intervention"||(interventionKind(event)||"unmarked")!==interventionType))return false;
    if (year && (!date || String(date.getFullYear()) !== year)) return false;
    if (month && (!date || String(date.getMonth()+1) !== month)) return false;
    if (category && categoryKey(event) !== category) return false;
    if (vehicleId && !(Array.isArray(event.vozila) && event.vozila.includes(vehicleId))) return false;
    if (!term) return true;
    const search = [
      event.naziv, event.lokacija, event.adresa, event.aktivnostNaziv, event.intervencijaPodvrstaNaziv, event.intervencijaRucniNaziv, event.tip, categoryName(event,cats),
      event.voditelj, event.opis, event.brojDojavnice, event.razlogUlaska, eventGroup(event,cats,activities)==="intervention"?interventionKindLabel(event):"",
      ...memberIds(event).map(id => names.get(id)),
      ...(Array.isArray(event.vozila) ? event.vozila.map(id => cars.get(id)) : []),
      ...(Array.isArray(event.oprema) ? event.oprema.map(id => eventEquipmentName(event,id,equipment.get(id))) : []),
    ].map(foldText).join(" ");
    return term.split(/\s+/).every(word => search.includes(word));
  });
  return result.sort((a,b) => {
    if (sort === "name") return String(a.naziv || "").localeCompare(String(b.naziv || ""),"hr",{sensitivity:"base"});
    const d1 = eventDate(a.pocetak), d2 = eventDate(b.pocetak);
    if (!d1 || !d2) return d1 ? -1 : d2 ? 1 : 0;
    return sort === "oldest" ? d1-d2 : d2-d1;
  });
}

export function eventSummary(events) {
  return events.reduce((s,event) => ({
    events: s.events+1, members: s.members+memberIds(event).length,
    minutes: s.minutes+eventDuration(event), memberMinutes: s.memberMinutes+memberMinutes(event),
  }), {events:0,members:0,minutes:0,memberMinutes:0});
}

export function parseMemberTime(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return 0;
  let n;
  if (/^\d+$/.test(raw)) n = Number(raw);
  else if (/^\d+:[0-5]\d$/.test(raw)) {
    const [h,m] = raw.split(":").map(Number);
    n = h*60+m;
  } else return null;
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

export function activityTone(event) {
  const key = foldText([event.aktivnostKategorijaNaziv,event.aktivnostNaziv,event.tip].filter(Boolean).join(" "));
  const group=eventGroup(event);
  if(group==="intervention")return "red";
  if(group==="youth")return "green";
  if(group==="training")return "blue";
  if (key.includes("vjezb") || key.includes("osposob") || key.includes("obuk")) return "blue";
  if (key.includes("prevent")) return "green";
  return "neutral";
}
