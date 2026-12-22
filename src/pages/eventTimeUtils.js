const validDate = date => date instanceof Date && Number.isFinite(date.getTime());
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
export const padTime = value => String(value).padStart(2, "0");
export const validClockPart = (value, max) => /^\d{1,2}$/.test(String(value)) && Number(value) <= max;

export function clockText(date) {
  return validDate(date) ? padTime(date.getHours()) + ":" + padTime(date.getMinutes()) : "";
}

export function timeAnchor(value, fallback, now = new Date()) {
  return new Date(validDate(value) ? value : validDate(fallback) ? fallback : now);
}

export function onCalendarDay(date, previous, fallbackStart) {
  if (!validDate(date)) return null;
  const time = validDate(previous) ? previous : validDate(fallbackStart) && sameDay(date, fallbackStart) ? fallbackStart : null;
  const result = new Date(date);
  result.setHours(time?.getHours() ?? 0, time?.getMinutes() ?? 0, time?.getSeconds() ?? 0, time?.getMilliseconds() ?? 0);
  return result;
}

export function setClock(date, hour, minute) {
  if (!validDate(date) || !validClockPart(hour, 23) || !validClockPart(minute, 59)) return null;
  // Ako je postojeće vrijeme nepromijenjeno, zadrži i točan trenutak (npr. ponovljeni sat kod promjene vremena).
  if (date.getHours() === Number(hour) && date.getMinutes() === Number(minute)) return new Date(date);
  const result = new Date(date);
  result.setHours(Number(hour), Number(minute), 0, 0);
  // Ne pretvaraj automatski nepostojeće lokalno vrijeme kod prelaska na ljetno računanje.
  return sameDay(result, date) && result.getHours() === Number(hour) && result.getMinutes() === Number(minute) ? result : null;
}

// Vehicle operations store a local calendar date plus HH:mm, not a UTC timestamp.
export function parseLocalDateTime(value) {
  const match=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value||"");
  if(!match) return null;
  const [y,m,d,h,mi]=match.slice(1).map(Number);
  const date=new Date(y,m-1,d,h,mi);
  return date.getFullYear()===y&&date.getMonth()===m-1&&date.getDate()===d&&date.getHours()===h&&date.getMinutes()===mi?date:null;
}

// Wrap each clock part without changing the selected calendar day.
export function stepClockPart(value,max,delta){
  const n=validClockPart(value,max)?Number(value):0;
  return padTime(((n+delta)%(max+1)+(max+1))%(max+1));
}

export const DURATION_SHORTCUTS=[[15,"15 min"],[30,"30 min"],[45,"45 min"],[60,"1 h"],[120,"2 h"]];
export function durationOffset(start,minutes){
  return validDate(start)&&DURATION_SHORTCUTS.some(([n])=>n===minutes)?new Date(start.getTime()+minutes*60000):null;
}
