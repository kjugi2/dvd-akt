// Datumi u evidenciji su kalendarski dani (YYYY-MM-DD), ne UTC vremena.
const pad = (n) => String(n).padStart(2, "0");
const string = (v) => v == null ? "" : String(v).trim();
const textFields = ["ime", "prezime", "uloga", "telefon", "email", "oib", "cin"];
const dateFields = ["datumRodenja", "lijecnicki"];
const collator = new Intl.Collator("hr", { sensitivity: "base", numeric: true });

export function normalizeMemberDate(value) {
  if (value?.toDate) value = value.toDate();
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) return "";
    value = `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`;
  }
  let match = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(string(value));
  if (!match) {
    const hr = /^(\d{1,2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{4})\.?$/.exec(string(value));
    if (hr) match = [hr[0], hr[3], pad(hr[2]), pad(hr[1])];
  }
  if (!match) return "";
  const [, y, m, d] = match;
  const parsed = new Date(`${y}-${m}-${d}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== `${y}-${m}-${d}`) return "";
  return `${y}-${m}-${d}`;
}

export function formatMemberDate(value) {
  const date = normalizeMemberDate(value);
  if (!date) return string(value) || "—";
  const [y, m, d] = date.split("-");
  return `${d}.${m}.${y}.`;
}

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

export function memberForm(member = {}) {
  const result = {};
  for (const key of textFields) result[key] = string(member[key]);
  for (const key of dateFields) result[key] = normalizeMemberDate(member[key]);
  result.specijalnosti = normalizeSpecialties(member.specijalnosti);
  return result;
}

export function memberRequiredOk(form) {
  return ["ime", "prezime", "uloga"].every((key) => string(form[key]).length > 0);
}

export function memberPayload(form, pendingSpecialty = "", original = {}) {
  const result = memberForm(form);
  if (!memberRequiredOk(result)) throw new Error("Unesi ime, prezime i ulogu.");
  result.specijalnosti = normalizeSpecialties([...result.specijalnosti, pendingSpecialty]);
  // Ne briši eventualne neuobičajene stare datume ako ih korisnik nije promijenio.
  for (const key of dateFields) {
    if (!result[key] && original[key] && !normalizeMemberDate(original[key])) {
      delete result[key];
    }
  }
  return result;
}

export const MEDICAL_WARNING_DAYS = 30;
export const MEDICAL_FILTERS = [
  ["valid", "Važeći"],
  ["soon", "Istječe uskoro"],
  ["expired", "Istekao"],
  ["missing", "Bez datuma"],
];

// Ovu funkciju može koristiti i početna stranica za buduća upozorenja.
export function medicalStatus(value, today = new Date(), warningDays = MEDICAL_WARNING_DAYS) {
  const date = normalizeMemberDate(value);
  const localToday = normalizeMemberDate(today);
  if (!date || !localToday) return { code: "missing", label: value ? "Provjeri datum" : "Nije upisan", days: null };
  const days = Math.round((Date.parse(date) - Date.parse(localToday)) / 86400000);
  if (days < 0) return { code: "expired", label: "Istekao", days };
  if (days === 0) return { code: "soon", label: "Istječe danas", days };
  if (days <= warningDays) return { code: "soon", label: days === 1 ? "Istječe sutra" : `Istječe za ${days} dana`, days };
  return { code: "valid", label: "Važeći", days };
}

export function memberSummary(members, today = new Date()) {
  const result = { total: members.length, valid: 0, soon: 0, expired: 0, missing: 0 };
  for (const member of members) result[medicalStatus(member.lijecnicki, today).code]++;
  return result;
}

function searchable(value) {
  return string(value).toLocaleLowerCase("hr").normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/đ/g, "d");
}

export function memberOptions(members, field) {
  return [...new Set(members.map((member) => string(member[field])).filter(Boolean))].sort(collator.compare);
}

export function filterMembers(members, { search = "", role = "", rank = "", medical = "" } = {}, today = new Date()) {
  const terms = searchable(search).split(/\s+/).filter(Boolean);
  return members.filter((member) => {
    if (role && string(member.uloga) !== role) return false;
    if (rank && string(member.cin) !== rank) return false;
    if (medical && medicalStatus(member.lijecnicki, today).code !== medical) return false;
    const haystack = searchable([...textFields.map((key) => member[key]), ...normalizeSpecialties(member.specijalnosti), ...dateFields.map((key) => formatMemberDate(member[key]))].join(" "));
    return terms.every((term) => haystack.includes(term));
  }).sort((a, b) => collator.compare(string(a.prezime), string(b.prezime)) || collator.compare(string(a.ime), string(b.ime)));
}
