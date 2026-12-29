// Datumi u evidenciji su kalendarski dani (YYYY-MM-DD), ne UTC vremena.
import { normalizeCalendarDate as normalizeMemberDate, formatCalendarDate as formatMemberDate, deadlineStatus as medicalStatus, DEFAULT_WARNING_DAYS } from "./calendarDates.js";
export { normalizeMemberDate, formatMemberDate, medicalStatus };
const string = (v) => v == null ? "" : String(v).trim();
const textFields = ["ime", "prezime", "uloga", "telefon", "email", "adresa", "oib", "cin", "imeRoditelja"];
const dateFields = ["datumRodenja", "lijecnicki", "lijecnickiDatum"];
const collator = new Intl.Collator("hr", { sensitivity: "base", numeric: true });

export function normalizeSpecialties(value) {
  const values = Array.isArray(value) ? value : [value];
  const unique = new Map();
  for (const item of values) {
    for (const part of string(item).split(/[,;\n]+/)) {
      const label = part.trim();
      const key = label.toLocaleLowerCase("hr");
      if (label && !unique.has(key)) unique.set(key, label);
    }
  }
  return [...unique.values()];
}

export const MEMBER_ROLES=["Operativni","Neoperativni","Podmladak / mladež"];
export const DUTY_OPTIONS=["Zapovjednik","Zamjenik zapovjednika","Predsjednik","Zamjenik predsjednika","Spremištar","Član zapovjedništva","Tajnik"];
export const SPECIALTY_OPTIONS=[
  {label:"Vozač C kategorije",icon:"🚒"},
  {label:"Izolacijski aparati",icon:"🫁"},
  {label:"Motorna pila",icon:"🪚"},
  {label:"Stručni ispit",icon:"📋"},
];
export function displayMemberRole(value,short=false){
  const role=string(value),key=searchable(role);
  if(["izvrsni (djelatni) clan","izvrsni clan","izvrsni","djelatni clan","djelatni","neoperativni","neoperativni clan","ostali clanovi dvd-a"].includes(key))return "Neoperativni";
  if(["operativni clan","operativni"].includes(key))return "Operativni";
  if(isYouthMember({uloga:role}))return "Podmladak / mladež";
  return role;
}
export function memberParticipantLabel(member={}){
  return [displayMemberRole(member.uloga,true),...normalizeSpecialties(member.duznosti)].filter(Boolean).join(" · ");
}
export const compareMembers=(a,b)=>collator.compare(string(a.prezime),string(b.prezime))||collator.compare(string(a.ime),string(b.ime));
export const compareMembersByName=(a,b)=>collator.compare(string(a.ime),string(b.ime))||compareMembers(a,b);
export const membershipGroup=(member={})=>isYouthMember(member)?"youth":displayMemberRole(member.uloga)==="Operativni"?"operational":"nonoperational";
export const specialtyIcon=value=>SPECIALTY_OPTIONS.find(item=>searchable(item.label)===searchable(value))?.icon||"✓";
export const hasChoice=(values,label)=>normalizeSpecialties(values).some(item=>searchable(item)===searchable(label));
export function toggleChoice(values,label){
  const list=normalizeSpecialties(values);
  return hasChoice(list,label)?list.filter(item=>searchable(item)!==searchable(label)):[...list,label];
}

export function memberForm(member = {}) {
  const result = {};
  for (const key of textFields) result[key] = string(member[key]);
  result.uloga=displayMemberRole(result.uloga);
  for (const key of dateFields) result[key] = normalizeMemberDate(member[key]);
  result.specijalnosti = normalizeSpecialties(member.specijalnosti);
  result.duznosti = normalizeSpecialties(member.duznosti);
  return result;
}

export function memberRequiredOk(form) {
  return ["ime", "prezime", "uloga"].every((key) => string(form[key]).length > 0);
}

export function memberPayload(form, pendingSpecialty = "", original = {}) {
  const result = memberForm(form);
  if (!memberRequiredOk(result)) throw new Error("Unesi ime, prezime i ulogu.");
  result.specijalnosti = normalizeSpecialties([...result.specijalnosti, pendingSpecialty]);
  if(result.lijecnickiDatum&&result.lijecnicki&&result.lijecnickiDatum>result.lijecnicki)throw new Error("Datum isteka liječničkog ne može biti prije obavljenog pregleda.");
  // Ne briši eventualne neuobičajene stare datume ako ih korisnik nije promijenio.
  for (const key of dateFields) {
    if (!result[key] && original[key] && !normalizeMemberDate(original[key])) {
      delete result[key];
    }
  }
  return result;
}

export const MEDICAL_WARNING_DAYS = DEFAULT_WARNING_DAYS;
export const MEDICAL_FILTERS = [
  ["valid", "Važeći"],
  ["soon", "Istječe uskoro"],
  ["expired", "Istekao"],
  ["missing", "Bez datuma"],
];

// Ovu funkciju može koristiti i početna stranica za buduća upozorenja.
export function memberSummary(members, today = new Date()) {
  const result = { total: members.length, valid: 0, soon: 0, expired: 0, missing: 0 };
  for (const member of members) result[medicalStatus(member.lijecnicki, today).code]++;
  return result;
}

function searchable(value) {
  return string(value).toLocaleLowerCase("hr").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/đ/g, "d");
}

export function memberOptions(members, field) {
  return [...new Set(members.flatMap(member=>field==="duznosti"?normalizeSpecialties(member.duznosti):[field==="uloga"?displayMemberRole(member.uloga):string(member[field])]).filter(Boolean))].sort(collator.compare);
}

export function filterMembers(members, { search = "", role = "", rank = "", medical = "", group = "", sort = "surname" } = {}, today = new Date()) {
  const terms = searchable(search).split(/\s+/).filter(Boolean);
  return members.filter((member) => {
    if(group==="other"&&isYouthMember(member)||group&&group!=="other"&&membershipGroup(member)!==group)return false;
    if (role && displayMemberRole(member.uloga) !== displayMemberRole(role) && !normalizeSpecialties(member.duznosti).includes(role)) return false;
    if (rank && string(member.cin) !== rank) return false;
    if (medical && medicalStatus(member.lijecnicki, today).code !== medical) return false;
    const haystack = searchable([...textFields.map((key) => member[key]), ...normalizeSpecialties(member.specijalnosti), ...normalizeSpecialties(member.duznosti), ...dateFields.map((key) => formatMemberDate(member[key]))].join(" "));
    return terms.every((term) => haystack.includes(term));
  }).sort(sort==="name"?compareMembersByName:compareMembers);
}

// Članstvo se određuje prema evidentiranoj ulozi, ne proizvoljno prema dobi.
export const YOUTH_ROLES=["Podmladak","Mladež"];
export function isYouthMember(member={}){
  if(["Voditelj podmlatka i mladeži","Mentor","Pomoćnik mentora"].includes(member.uloga))return false;
  return /\b(podmla|mladez|djecj|djeca|dijete)/.test(searchable(member.uloga));
}
