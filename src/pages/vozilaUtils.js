import {vehicleAvailable,currentTrip,currentFault} from "./operativaUtils.js";
import { normalizeCalendarDate, deadlineStatus } from "./calendarDates.js";

export const VEHICLE_TYPES = [
  "Navalno vozilo", "Autocisterna", "Kombi", "Tehničko vozilo",
  "Vozilo za šumske požare", "Autoljestve", "Zapovjedno vozilo",
  "Prijevozno vozilo", "Prikolica", "Ostalo",
];
export const VEHICLE_STATUSES = ["Operativno", "U servisu", "Neispravno", "Izvan uporabe"];
const string = (v) => v == null ? "" : String(v).trim();
const fold = (v) => string(v).toLocaleLowerCase("hr").normalize("NFD").replace(/\p{Diacritic}/gu,"").replace(/đ/g,"d");
export const VEHICLE_SPEC_FIELDS=[
  {key:"kolicinaVode",label:"Količina vode (l)",placeholder:"Npr. 2000",absentLabel:"Nema vode"},
  {key:"kolicinaPjenila",label:"Količina pjenila (l)",placeholder:"Npr. 200",absentLabel:"Nema pjenila"},
  {key:"vrstaPumpe",label:"Vrsta pumpe",placeholder:"Npr. 16/8",absentLabel:"Nema pumpe"},
];
export const VEHICLE_SPEC_ABSENT="Nema";
export const vehicleSpecDisplay=value=>string(value)||"Nije upisano";
const TEXT_FIELDS = ["tip","model","registracija","status","oznaka","godina","kilometraza","napomena",...VEHICLE_SPEC_FIELDS.map(f=>f.key)];
const DATE_FIELDS = ["tehnicki","servis","registracijaVrijediDo","sljedeciServis"];
export const deadlineFields = [
  { key:"registracijaVrijediDo", label:"Registracija vrijedi do" },
  { key:"sljedeciServis", label:"Sljedeći servis" },
];

export function vehicleForm(vehicle = {}) {
  const values = {};
  for (const key of TEXT_FIELDS) values[key] = string(vehicle[key]);
  for (const key of DATE_FIELDS) values[key] = normalizeCalendarDate(vehicle[key]);
  return values;
}
export function vehicleRequiredOk(form) {
  return ["tip","model","registracija","status"].every(key => string(form[key]).length);
}
export function vehiclePayload(form, original = {}) {
  const values = vehicleForm(form);
  if (!vehicleRequiredOk(values)) throw new Error("Unesi tip, model, registraciju i status.");
  values.registracija = values.registracija.toLocaleUpperCase("hr");
  for (const key of DATE_FIELDS) {
    if (!values[key] && original[key] && !normalizeCalendarDate(original[key])) delete values[key];
  }
  return values;
}

export function vehicleLabel(vehicle = {}) {
  return [vehicle.oznaka, vehicle.model, vehicle.registracija].filter(Boolean).join(" · ") || vehicle.tip || "Vozilo";
}
export const vehicleStatusTone = (status) => ({
  "Operativno":"valid", "U servisu":"soon", "Neispravno":"expired", "Izvan uporabe":"missing",
}[status] || "missing");
export function vehicleDeadlines(vehicle, today = new Date()) {
  return deadlineFields.map(field => ({key:field.key, title:field.label, date:vehicle[field.key], ...deadlineStatus(vehicle[field.key], today)}));
}
export function vehicleSummary(vehicles, today = new Date()) {
  const summary = {total:vehicles.length, operational:0, unavailable:0, due:0};
  for (const vehicle of vehicles) {
    if (vehicle.status === "Operativno") summary.operational++;
    else summary.unavailable++;
    if (vehicleDeadlines(vehicle,today).some(d => d.code === "soon" || d.code === "expired")) summary.due++;
  }
  return summary;
}
export function filterVehicles(vehicles, {search="", type="", status="", health="", deadline=""} = {}, today = new Date()) {
  const terms = fold(search).split(/\s+/).filter(Boolean);
  return vehicles.filter(v => {
    if (type && v.tip !== type) return false;
    if (status && v.status !== status) return false;
    if (health === "unavailable" && v.status === "Operativno"&&!currentFault(v)) return false;
    if (health === "available" && !vehicleAvailable(v)) return false;
    if (health === "terrain" && !currentTrip(v)) return false;
    if (deadline && !vehicleDeadlines(v,today).some(d => deadline === "attention" ? ["soon","expired"].includes(d.code) : d.code === deadline)) return false;
    const label = fold([...TEXT_FIELDS.map(key => v[key]), ...DATE_FIELDS.map(key => v[key])].join(" "));
    return terms.every(t => label.includes(t));
  }).sort((a,b) => vehicleLabel(a).localeCompare(vehicleLabel(b),"hr",{numeric:true,sensitivity:"base"}));
}
export function vehicleReferences(events, assets) {
  const references = new Map();
  const record = (id, kind, active = true) => {
    if (!id) return;
    if (!references.has(id)) references.set(id,{events:0,assets:0,activeAssets:0});
    const item = references.get(id);
    item[kind]++;
    if (kind === "assets" && active) item.activeAssets++;
  };
  for (const event of events) for (const id of new Set(Array.isArray(event.vozila) ? event.vozila : [])) record(id,"events");
  for (const asset of assets) if (asset.lokacija === "Vozila") record(asset.voziloId,"assets",asset.status !== "Rashodovano");
  return references;
}
export const vehicleRoute = (orgId, path, vehicleId) =>
  `/app/${encodeURIComponent(orgId)}/${path}?vozilo=${encodeURIComponent(vehicleId)}`;
