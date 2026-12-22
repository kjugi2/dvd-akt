// Izračuni prikaza; ne mijenjaju postojeće Firestore zapise.
export const foldText = (value) => String(value ?? "").toLocaleLowerCase("hr")
  .normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/đ/g, "d").trim();

export const EVENT_GROUPS=[["intervention","Intervencija"],["activity","Ostala aktivnost"],["youth","Podmladak / mladež"]];
export const eventGroupLabel=key=>EVENT_GROUPS.find(([id])=>id===key)?.[1]||"Aktivnost";
export function categoryGroup(category={}){
  if(EVENT_GROUPS.some(([id])=>id===category.vrstaDogadaja))return category.vrstaDogadaja;
  const text=foldText(category.naziv);
  return /\bintervenc/.test(text)?"intervention":/\b(podmla|mladez|djece|djeca|djecj|djecu)/.test(text)?"youth":"activity";
}
export function eventGroup(event={},categories=[],activities=[]){
  if(EVENT_GROUPS.some(([id])=>id===event.vrstaDogadaja))return event.vrstaDogadaja;
  const cat=categories.find(c=>c.id===event.aktivnostKategorijaId);
  if(cat?.vrstaDogadaja)return categoryGroup(cat);
  const a=activities.find(r=>r.id===event.aktivnostId);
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

export function filterEvents(events, {query="", year="", month="", category="", sort="newest", vehicleId="", group=""}, lookups = {}) {
  const term = foldText(query);
  const names = lookups.members || new Map();
  const cars = lookups.vehicles || new Map();
  const equipment = lookups.equipment || new Map();
  const cats = lookups.categories || [];
  const activities=lookups.activities||[];
  const result = events.filter(event => {
    const date = eventDate(event.pocetak);
    if(group&&eventGroup(event,cats,activities)!==group)return false;
    if (year && (!date || String(date.getFullYear()) !== year)) return false;
    if (month && (!date || String(date.getMonth()+1) !== month)) return false;
    if (category && categoryKey(event) !== category) return false;
    if (vehicleId && !(Array.isArray(event.vozila) && event.vozila.includes(vehicleId))) return false;
    if (!term) return true;
    const search = [
      event.naziv, event.lokacija, event.aktivnostNaziv, event.intervencijaPodvrstaNaziv, event.intervencijaRucniNaziv, event.tip, categoryName(event,cats),
      event.voditelj, event.opis,
      ...memberIds(event).map(id => names.get(id)),
      ...(Array.isArray(event.vozila) ? event.vozila.map(id => cars.get(id)) : []),
      ...(Array.isArray(event.oprema) ? event.oprema.map(id => equipment.get(id)) : []),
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
  if (key.includes("vjezb") || key.includes("osposob") || key.includes("obuk")) return "blue";
  if (key.includes("prevent")) return "green";
  return "neutral";
}
