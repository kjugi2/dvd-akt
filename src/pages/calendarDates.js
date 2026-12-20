// Zajednička obrada kalendarskih rokova bez pomaka datuma zbog vremenske zone.
const pad = (n) => String(n).padStart(2, "0");
const string = (v) => v == null ? "" : String(v).trim();
export const DEFAULT_WARNING_DAYS = 30;

export function normalizeCalendarDate(value) {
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

export function formatCalendarDate(value) {
  const date = normalizeCalendarDate(value);
  if (!date) return string(value) || "—";
  const [y, m, d] = date.split("-");
  return `${d}.${m}.${y}.`;
}

export function deadlineStatus(value, today = new Date(), warningDays = DEFAULT_WARNING_DAYS) {
  const date = normalizeCalendarDate(value);
  const localToday = normalizeCalendarDate(today);
  if (!date || !localToday) return { code: "missing", label: value ? "Provjeri datum" : "Nije upisan", days: null };
  const days = Math.round((Date.parse(date) - Date.parse(localToday)) / 86400000);
  if (days < 0) return { code: "expired", label: "Istekao", days };
  if (days === 0) return { code: "soon", label: "Istječe danas", days };
  if (days <= warningDays) return { code: "soon", label: days === 1 ? "Istječe sutra" : `Istječe za ${days} dana`, days };
  return { code: "valid", label: "Važeći", days };
}

