// FireTrack – trajna provedba inventure i ispis izvještaja
import { useEffect, useMemo, useState } from "react";

import { db } from "../lib/firebase";
import { loadInventories, createInventory, saveInventory, closeInventory } from "../services/inventar";

const STANJA = ["Ispravno", "Za servis", "Neispravno", "Nije pregledano"];
const NUM = new Intl.NumberFormat("hr-HR", { maximumFractionDigits: 6 });
const humanQty = (value) => value === "" || value == null ? "—" : NUM.format(Number(value));
const today = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
};
const fmtDate = (date) => date ? date.split("-").reverse().join(".") + "." : "—";
const discrepancy = (row) => row.actual === "" ? null : Math.round((Number(row.actual) - Number(row.kolicina)) * 1e6) / 1e6;
const signedQty = (diff) => diff == null ? "—" : (diff > 0 ? "+" : "") + humanQty(diff);
const emptySetup = () => ({ date: today(), mode: "", scope: "", category: "", commission: ["", "", ""], note: "" });
const JEDINICE = ["kom", "par", "komplet", "m", "l", "kg"];
const FULL_MODES = ["initial", "annual"];
const modeName = (mode) => ({ initial: "Početna inventura", annual: "Godišnja inventura", control: "Kontrolna inventura" }[mode] || "Inventura");
const isFull = (s) => FULL_MODES.includes(s.mode) || (!s.scopeKey && !s.category && !s.mode);
const previousFull = (archive, date) => archive.filter((s) => isFull(s) && s.date <= date)
  .sort((a, b) => b.date.localeCompare(a.date) || String(b.completedAt || "").localeCompare(String(a.completedAt || "")))[0] || null;
const scopeIncludes = (row, scope, category) =>
  (!category || row.kategorija === category) && (!scope || (scope.startsWith("vehicle:") ? row.lokacija === "Vozila" && row.voziloId === scope.slice(8) : row.lokacija === scope));
const aggregatePrevious = (snapshot) => new Map((snapshot || []).map((p) => [p.id, p]));
function snapshotRows({ items, previous, mode, locationName, scope = "", category = "" }) {
  const prior = aggregatePrevious(previous);
  const current = items.filter((r) => r.status !== "Rashodovano" && scopeIncludes(r, scope, category));
  const rows = current.map((r) => ({
    ...r, locationLabel: locationName(r), previousQty: prior.has(r.id) ? Number(prior.get(r.id).actual) : (mode === "annual" ? 0 : null),
    priorPresent: prior.has(r.id), actual: mode === "initial" ? Number(r.kolicina) : "",
    actualCondition: mode === "initial" ? (r.stanje || "Nije pregledano") : "", actualNote: "", inactive: false,
  }));
  // U godišnjoj inventuri obuhvaćamo i stavke iz prethodne zaključane inventure
  // koje su u međuvremenu uklonjene ili rashodovane; očekivano stanje im je 0.
  if (mode === "annual") {
    const currentIds = new Set(current.map((r) => r.id));
    for (const p of previous || []) {
      if (currentIds.has(p.id)) continue;
      const live = items.find((r) => r.id === p.id);
      if (!live && Number(p.actual) === 0) continue;
      rows.push({ ...p, kolicina: 0, previousQty: Number(p.actual), priorPresent: true, actual: "", actualCondition: "",
        actualNote: "", inactive: true, inactiveReason: live?.status === "Rashodovano" ? "Rashodovano" : "Nije u aktivnom popisu" });
    }
  }
  return rows.sort((a, b) => String(a.inv).localeCompare(String(b.inv), "hr", { numeric: true }));
}
function refreshRows(active, items, locationName) {
  const baseline = snapshotRows({ items, previous: active.previousRows || [], mode: active.mode, locationName,
    scope: active.scopeKey, category: active.category });
  const old = new Map(active.rows.map((r) => [r.id, r]));
  const fresh = baseline.map((r) => {
    const before = old.get(r.id);
    if (!before) return r;
    old.delete(r.id);
    const autoInitial = active.mode === "initial" && Number(before.actual) === Number(before.kolicina) && !before.actualNote;
    return { ...r, actual: autoInitial ? r.kolicina : before.actual, actualCondition: before.actualCondition || r.actualCondition, actualNote: before.actualNote };
  });
  // Ne brišemo već popisanu stavku samo zato što je uklonjena iz žive evidencije.
  for (const before of old.values()) {
    fresh.push({ ...before, kolicina: 0, inactive: true, inactiveReason: "Nije više u odabranom obuhvatu" });
  }
  return fresh;
}

// U izvještaj se upisuje samo HTML-escaped tekst, uključujući nazive i napomene korisnika.
const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[c]));
const reportCell = (value, css = "") => '<td class="' + css + '">' + esc(value === "" || value == null ? "—" : value) + "</td>";
const reportCSS = `
@page { size: A4 landscape; margin: 13mm; }
* { box-sizing: border-box; }
body { font-family: Arial, sans-serif; color: #222; margin: 0; font-size: 11px; }
h1 { margin: 12px 0 5px; font-size: 21px; text-align: center; }
.org { font-size: 15px; font-weight: bold; text-align: center; margin-bottom: 10px; }
.mark { text-align: center; font-size: 11px; font-weight: bold; color: #a42620; margin-bottom: 14px; }
.meta { margin: 12px 0; display: grid; grid-template-columns: 1fr 1fr; gap: 5px 16px; }
table { width: 100%; border-collapse: collapse; table-layout: auto; margin: 12px 0; }
thead { display: table-header-group; }
th { background: #ededed; text-align: left; font-weight: bold; }
th,td { border: 1px solid #ccc; padding: 6px; vertical-align: top; overflow-wrap: anywhere; }
tr { break-inside: avoid; page-break-inside: avoid; }
.num { white-space: nowrap; text-align: right; font-variant-numeric: tabular-nums; }
.minus { color: #aa211d; font-weight: bold; }
.plus { color: #26713c; font-weight: bold; }
.summary { display: flex; flex-wrap: wrap; gap: 10px 24px; padding: 8px; border: 1px solid #ccc; }
.note { white-space: pre-wrap; overflow-wrap: anywhere; }
.signatures { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 14px; margin-top: 30px; break-inside: avoid; page-break-inside: avoid; }
.sig { min-width: 150px; flex: 1; text-align: center; margin-top: 20px; border-top: 1px solid #444; padding-top: 5px; }
.footer { color: #777; margin-top: 25px; padding-top: 8px; border-top: 1px solid #ddd; text-align: center; }
.toolbar { padding: 10px; background: #f5f5f5; margin-bottom: 12px; }
.toolbar button { font: inherit; padding: 8px 12px; }
@media screen { body { padding: 20px; max-width: 1200px; margin: auto; } }
@media print { .toolbar { display: none; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
`;

function openPrintable({ title, orgName, metadata, headings, rows, summary = "", extra = "" }) {
  const preview = window.open("", "_blank");
  if (!preview) { window.alert("Preglednik je blokirao prozor za ispis. Dopusti otvaranje prozora za FireTrack."); return; }
  preview.opener = null;
  const meta = metadata.map(([key, value]) => "<div><b>" + esc(key) + ":</b> " + esc(value) + "</div>").join("");
  const table = "<table><thead><tr>" + headings.map((h) => "<th>" + esc(h) + "</th>").join("") + "</tr></thead><tbody>" + rows.map((r) => "<tr>" + r.join("") + "</tr>").join("") + "</tbody></table>";
  preview.document.open();
  preview.document.write("<!doctype html><html lang='hr'><head><meta charset='utf-8'><title>" + esc(title) + "</title><style>" + reportCSS + "</style></head><body>" +
    "<div class='toolbar'><button id='print-report'>Ispiši / Spremi kao PDF</button> U prozoru za ispis odaberi Spremi kao PDF.</div>" +
    "<div class='org'>" + esc(orgName || "Vatrogasno društvo") + "</div><h1>" + esc(title) + "</h1><div class='meta'>" + meta + "</div>" +
    summary + table + extra + "<div class='footer'>FireTrack · Evidencija imovine</div></body></html>");
  preview.document.close();
  preview.document.getElementById("print-report")?.addEventListener("click", () => preview.print());
  preview.focus();
}

export function printAssetList({ rows, orgName, scope, locationName }) {
  const headings = ["Inv. broj", "Naziv opreme", "Kategorija", "Lokacija", "Podlokacija", "Količina", "JM", "Stanje", "Status"];
  openPrintable({
    title: "INVENTARSKI POPIS", orgName,
    metadata: [["Datum izrade", fmtDate(today())], ["Obuhvat", scope], ["Broj stavki", rows.length]],
    headings, rows: rows.map((r) => [
      reportCell(r.inv), reportCell(r.naziv), reportCell(r.kategorija), reportCell(locationName(r)),
      reportCell(r.podlokacija), reportCell(humanQty(r.kolicina), "num"), reportCell(r.jedinica), reportCell(r.stanje), reportCell(r.status),
    ]),
  });
}

function counts(rows) {
  return rows.reduce((acc, r) => {
    const diff = discrepancy(r);
    if (r.actual === "" || !r.actualCondition) acc.unchecked += 1;
    if (diff === 0) acc.same += 1;
    if (diff < 0) acc.shortage += 1;
    if (diff > 0) acc.excess += 1;
    if (["Za servis", "Neispravno"].includes(r.actualCondition)) acc.bad += 1;
    return acc;
  }, { unchecked: 0, same: 0, shortage: 0, excess: 0, bad: 0 });
}

function printSession(session) {
  const c = counts(session.rows);
  const signatures = [...session.commission, "Odgovorna osoba"].map((name) =>
    "<div class='sig'>" + esc(name) + "</div>").join("");
  const summary = "<div class='summary'><span><b>Stavki:</b> " + session.rows.length +
    "</span><span><b>Bez razlike:</b> " + c.same + "</span><span><b>Manjak:</b> " + c.shortage +
    "</span><span><b>Višak:</b> " + c.excess + "</span><span><b>Za servis / neispravno:</b> " + c.bad + "</span></div>";
  openPrintable({
    title: "ZAPISNIK O PROVEDENOJ INVENTURI", orgName: session.orgName,
    metadata: [["Datum inventure", fmtDate(session.date)], ["Vrsta / revizija", modeName(session.mode) + " · " + (session.revision || 1)], ["Obuhvat", session.scopeLabel], ["Kategorija", session.category || "Sve kategorije"], ["Prethodna inventura", session.previousDate ? fmtDate(session.previousDate) + " (rev. " + (session.previousRevision || 1) + ")" : "—"], ["Inventurna komisija", session.commission.join(", ") || "—"], ...(session.correctionReason ? [["Razlog ispravka", session.correctionReason]] : [])],
    summary,
    headings: ["Inv. broj", "Naziv", "Lokacija / pozicija", "Prethodno", "Evid.", "Zatečeno", "Razlika", "JM", "Zatečeno stanje", "Napomena"],
    rows: session.rows.map((r) => {
      const diff = discrepancy(r);
      return [reportCell(r.inv), reportCell(r.naziv), reportCell([r.locationLabel, r.podlokacija].filter(Boolean).join(" / ")),
        reportCell(humanQty(r.previousQty), "num"), reportCell(humanQty(r.kolicina), "num"), reportCell(humanQty(r.actual), "num"),
        reportCell(signedQty(diff), "num" + (diff < 0 ? " minus" : diff > 0 ? " plus" : "")),
        reportCell(r.jedinica), reportCell(r.actualCondition), reportCell([r.inactiveReason, r.actualNote].filter(Boolean).join(" · "))];
    }),
    extra: "<div class='note'><b>Zaključak / napomena komisije:</b> " + esc(session.note || "—") + "</div><div class='signatures'>" + signatures + "</div>",
  });
}

function MatchStats({ rows }) {
  const c = counts(rows);
  return <div className="inv-report-stats">
    <div><small>Popisano</small><strong>{rows.length - c.unchecked} / {rows.length}</strong></div>
    <div><small>Bez razlike</small><strong>{c.same}</strong></div>
    <div className="inv-danger"><small>Manjak</small><strong>{c.shortage}</strong></div>
    <div className="inv-good"><small>Višak</small><strong>{c.excess}</strong></div>
    <div className="inv-warning"><small>Za servis / neispravno</small><strong>{c.bad}</strong></div>
  </div>;
}

function CountTable({ rows, onChange, onRemove, categories, correction = false, locked = false }) {
  const field = (r, key, placeholder, type = "text") => <input type={type} value={r[key] ?? ""} placeholder={placeholder} min={type === "number" ? 0 : undefined} step={type === "number" ? "any" : undefined} onChange={(e) => onChange(r.id, key, e.target.value)} aria-label={placeholder + ": " + r.naziv}/>;
  return <div className="table-wrap inv-count-wrap"><table className="inv-count-table">
    <thead><tr><th>Inv. broj / naziv</th><th>Lokacija / pozicija</th><th>Prethodno</th><th>Evid.</th><th>Zatečeno</th><th>Razlika</th><th>Stanje</th><th>Napomena</th>{correction && <th>Akcije</th>}</tr></thead>
    <tbody>{rows.map((r) => {
      const diff = discrepancy(r);
      return <tr key={r.id}>
        <td>{correction ? <div className="inv-cell-edit">{field(r,"inv","Inventarski broj")}{field(r,"naziv","Naziv opreme")}<select value={r.kategorija || ""} aria-label="Kategorija" onChange={(e) => onChange(r.id, "kategorija", e.target.value)}><option value="">Odaberi kategoriju</option>{categories.map((c) => <option key={c}>{c}</option>)}</select></div> : <><small>{r.inv || "—"}</small><strong>{r.naziv}</strong>{r.priorPresent === false && r.previousQty === 0 && <small className="inv-new-item">Nova stavka</small>}</>}</td>
        <td>{correction ? <div className="inv-cell-edit">{field(r,"locationLabel","Lokacija")}{field(r,"podlokacija","Podlokacija")}</div> : <>{r.locationLabel}{r.podlokacija && <small>{r.podlokacija}</small>}</>}{r.inactive && <small className="inv-inactive-item">{r.inactiveReason || "Izvan aktivnog popisa"}</small>}</td>
        <td className="inv-qty">{humanQty(r.previousQty)}</td>
        <td className="inv-qty">{correction ? <div className="inv-cell-edit">{field(r,"kolicina","Evidentirana količina","number")}<select value={r.jedinica} onChange={(e) => onChange(r.id,"jedinica",e.target.value)} aria-label="Jedinica mjere">{JEDINICE.map((u) => <option key={u}>{u}</option>)}</select></div> : <>{humanQty(r.kolicina)} <small>{r.jedinica}</small></>}</td>
        <td>{locked ? humanQty(r.actual) : <input type="number" min="0" step={["kom", "par", "komplet"].includes(r.jedinica) ? "1" : "any"} value={r.actual} placeholder="—" onChange={(e) => onChange(r.id, "actual", e.target.value)} aria-label={"Zatečena količina: " + r.naziv}/>}</td>
        <td><span className={diff < 0 ? "inv-diff inv-danger" : diff > 0 ? "inv-diff inv-good" : "inv-diff"}>{signedQty(diff)}</span></td>
        <td>{locked ? r.actualCondition : <select value={r.actualCondition} onChange={(e) => onChange(r.id, "actualCondition", e.target.value)} aria-label={"Zatečeno stanje: " + r.naziv}><option value="">Odaberi…</option>{STANJA.map((s) => <option key={s}>{s}</option>)}</select>}</td>
        <td>{locked ? r.actualNote || "—" : <input type="text" value={r.actualNote} placeholder="Napomena…" onChange={(e) => onChange(r.id, "actualNote", e.target.value)} aria-label={"Napomena: " + r.naziv}/>}</td>
        {correction && <td><button type="button" className="btn-danger inv-small" onClick={() => onRemove(r.id)}>Ukloni</button></td>}
      </tr>;
    })}</tbody>
  </table></div>;
}
export default function InventuraIzvjestaji({ orgId, uid, canAdmin, tab, onTab, items, categories, locations, vehicles, locationName, orgName, clanovi }) {
  const [setup, setSetup] = useState(emptySetup);
  const [active, setActive] = useState(null);
  const [archive, setArchive] = useState([]);
  const [otherDrafts, setOtherDrafts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const applyLoaded = ({ archive: locked, drafts }) => {
    setArchive(locked);
    setActive(drafts[0] || null);
    setOtherDrafts(drafts.slice(1));
    setDirty(false);
  };
  useEffect(() => {
    let alive = true;
    loadInventories(db, orgId).then((result) => {
      if (alive) { applyLoaded(result); setLoading(false); }
    }).catch((err) => {
      if (alive) { setLoadError(err.message); setLoading(false); }
    });
    return () => { alive = false; };
  }, [orgId]);
  useEffect(() => {
    if (!dirty && !busy) return;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, busy]);
  const [selectedId, setSelectedId] = useState(null);
  const [selectedRevision, setSelectedRevision] = useState(null);
  const [error, setError] = useState("");
  const record = archive.find((s) => s.id === selectedId);
  const selected = selectedRevision != null && record ? (record.versions || []).find((v) => v.revision === selectedRevision) || record : record;
  const members = useMemo(() => [...new Set((clanovi || []).map((c) => [c.ime, c.prezime].filter(Boolean).join(" ")).filter(Boolean))].sort((a, b) => a.localeCompare(b, "hr")), [clanovi]);
  const hasFull = archive.some(isFull);
  const mode = setup.mode || (hasFull ? "annual" : "initial");
  const actualMode = !hasFull && mode === "annual" ? "initial" : hasFull && mode === "initial" ? "annual" : mode;
  const scope = actualMode === "control" ? setup.scope : "";
  const category = actualMode === "control" ? setup.category : "";
  const prev = actualMode === "annual" ? previousFull(archive, setup.date) : null;
  const eligible = items.filter((r) => r.status !== "Rashodovano" && scopeIncludes(r, scope, category));
  const scopeLabel = !scope ? "Cijelo društvo" : scope.startsWith("vehicle:") ? vehicles.find((v) => v.id === scope.slice(8))?.label || "Vozilo nije dostupno" : scope;
  const updateSetup = (key, value) => { setSetup((old) => ({ ...old, [key]: value })); setError(""); };
  const updateCommission = (idx, value) => { setSetup((old) => ({ ...old, commission: old.commission.map((c, i) => i === idx ? value : c) })); setError(""); };
  const markDirty = () => { setDirty(true); setSaveMessage(""); setError(""); };
  async function reload() {
    if (busy) return;
    if (dirty && !window.confirm("Odbaciti nespremljene lokalne izmjene i učitati stanje iz baze?")) return;
    setBusy(true); setLoadError(""); setError("");
    try { applyLoaded(await loadInventories(db,orgId)); setSaveMessage("Učitano iz baze."); }
    catch (err) { setLoadError(err.message); }
    finally { setBusy(false); }
  }
  async function openDraft(data, source = null) {
    setBusy(true); setError(""); setSaveMessage("");
    try {
      const draft = await createInventory(db,orgId,uid,data,source);
      setActive(draft); setDirty(true); onTab("count");
      const saved = await saveInventory(db,orgId,uid,draft);
      setActive(saved); setDirty(false); setSaveMessage("Radna inventura spremljena.");
    } catch (err) { setError("Spremanje nije uspjelo: " + err.message); }
    finally { setBusy(false); }
  }
  async function start(e) {
    e.preventDefault();
    if (busy || active) return;
    if (!setup.date) return setError("Odaberi datum inventure.");
    if (actualMode === "annual" && !prev) return setError("Odaberi datum na koji postoji prethodna zaključana godišnja inventura.");
    const rows = snapshotRows({ items, previous: prev?.rows || [], mode: actualMode, locationName, scope, category });
    if (!rows.length) return setError("Odabrani obuhvat nema inventarskih stavki.");
    await openDraft({
      date: setup.date, orgName, scopeKey: scope, scopeLabel, category, mode: actualMode,
      commission: setup.commission.map((s) => s.trim()), note: setup.note.trim(),
      previousDate: prev?.date || "", previousId: prev?.docId || "", previousRevision: prev?.revision || null,
      previousRows: (prev?.rows || []).map((r) => ({ ...r })), rows, revision: 1, correctionReason: "",
    });
  }
  // Nabava se dodaje u otvorenu radnu snimku, nikad u zaključanu arhivu.
  // Ako je prvo spremanje prekinuto, početni popis možemo ponovo izračunati iz baze.
  useEffect(() => {
    if (!active || busy || active.correction) return;
    const candidate = snapshotRows({ items, previous: active.previousRows || [], mode: active.mode, locationName,
      scope: active.scopeKey, category: active.category });
    const rowIds = new Set(active.rows.map((r) => r.id));
    const additions = candidate.filter((r) => !rowIds.has(r.id));
    if (additions.length) {
      setActive((old) => old && old.docId === active.docId && !old.correction
        ? { ...old, rows: [...old.rows, ...additions.filter((r) => !old.rows.some((x) => x.id === r.id))] }
        : old);
      setDirty(true); setSaveMessage("");
    }
  }, [items, active, busy, locationName]);
  useEffect(() => {
    if (!active?.correction || active.generation || active.rows.length || busy) return;
    const versions = archive.flatMap((s) => [s, ...(s.versions || [])]);
    const source = versions.find((s) => s.docId === active.correctsId);
    if (source) {
      setActive((old) => ({ ...old, rows: source.rows.map((r) => ({ ...r })) }));
      setDirty(true);
    }
  }, [active, archive, busy]);
  function changeRow(id, key, value) {
    setActive((old) => ({ ...old, rows: old.rows.map((r) => r.id === id ? { ...r, [key]: value } : r) }));
    markDirty();
  }
  function changeActive(key, value) { setActive((old) => ({ ...old, [key]: value })); markDirty(); }
  function syncCurrent() {
    if (!window.confirm("Osvježiti radni popis iz žive evidencije? Dodaju se nove stavke, a već unesene zatečene količine ostaju spremljene.")) return;
    setActive((old) => ({ ...old, rows: refreshRows(old, items, locationName) })); markDirty();
  }
  async function unlock(session) {
    if (active || busy || !canAdmin) return;
    if (!window.confirm("Otključati zapisnik radi ispravka? Stara zaključana verzija ostaje sačuvana, a promjene ne utječu na živi popis imovine.")) return;
    await openDraft({ ...session, correctionReason: "", rows: session.rows.map((r) => ({ ...r })), commission: [...session.commission] }, session);
  }
  function addCorrectionRow() {
    setActive((old) => ({ ...old, rows: [...old.rows, { id: crypto.randomUUID(), inv: "", naziv: "", kategorija: "", locationLabel: "", podlokacija: "", kolicina: 0, jedinica: "kom", previousQty: null, actual: "", actualCondition: "", actualNote: "" }] }));
    markDirty();
  }
  function removeCorrectionRow(id) {
    if (window.confirm("Ukloniti stavku iz ispravka zapisnika? Živa evidencija neće se mijenjati.")) {
      setActive((old) => ({ ...old, rows: old.rows.filter((r) => r.id !== id) })); markDirty();
    }
  }
  async function saveWorking() {
    if (busy || !active) return;
    setBusy(true); setError(""); setSaveMessage("");
    try {
      const saved = await saveInventory(db,orgId,uid,active);
      setActive(saved); setDirty(false); setSaveMessage("Radna inventura spremljena u bazu.");
    } catch (err) { setError("Spremanje nije uspjelo: " + err.message); }
    finally { setBusy(false); }
  }
  async function finish() {
    if (busy || !canAdmin) return;
    if (!active.correction) {
      const known = new Set(active.rows.map((r) => r.id));
      const missing = snapshotRows({ items, previous: active.previousRows || [], mode: active.mode, locationName, scope: active.scopeKey, category: active.category }).some((r) => !known.has(r.id));
      if (missing) return setError("U živi popis dodane su nove stavke. Osvježi inventuru i pregledaj ih prije zaključavanja.");
    }
    if (!active.date || !active.rows.length) return setError("Upiši datum i zadrži barem jednu stavku.");
    if (active.previousDate && active.date < active.previousDate) return setError("Datum inventure ne može biti prije usporedne zaključane inventure.");
    const seen = new Set();
    for (const row of active.rows) {
      const inv = String(row.inv || "").trim();
      const whole = ["kom", "par", "komplet"].includes(row.jedinica);
      if (!inv || !String(row.naziv || "").trim() || !String(row.locationLabel || "").trim() || !row.kategorija)
        return setError("Popuni inventarski broj, naziv, kategoriju i lokaciju svih stavki.");
      if (seen.has(inv.toLocaleLowerCase("hr"))) return setError("Ponovljeni inventarski broj: " + inv);
      seen.add(inv.toLocaleLowerCase("hr"));
      if (row.actual === "" || row.kolicina === "" || !Number.isFinite(Number(row.actual)) || !Number.isFinite(Number(row.kolicina)) || Number(row.actual) < 0 || Number(row.kolicina) < 0 || (whole && (!Number.isInteger(Number(row.actual)) || !Number.isInteger(Number(row.kolicina)))) || !row.actualCondition)
        return setError("Provjeri evidentiranu i zatečenu količinu te stanje za: " + row.naziv + ".");
    }
    const commission = active.commission.map((c) => (c || "").trim()).filter(Boolean);
    if (!commission.length) return setError("Upiši barem jednog člana komisije prije zaključavanja.");
    if (active.correction && !active.correctionReason.trim()) return setError("Upiši razlog ispravka zaključane inventure.");
    if (!window.confirm("Zaključati inventuru? Zapisnik će se sačuvati kao zasebna povijesna snimka. Živi popis opreme neće se automatski mijenjati.")) return;
    setBusy(true); setError(""); setSaveMessage("");
    try {
      const ready = { ...active, commission,
        correctionReason: active.correctionReason?.trim() || "",
        rows: active.rows.map((r) => ({ ...r, inv: String(r.inv).trim(), naziv: String(r.naziv).trim(), kolicina: Number(r.kolicina), actual: Number(r.actual) })),
      };
      const saved = await saveInventory(db,orgId,uid,ready);
      setActive(saved); setDirty(false);
      await closeInventory(db,orgId,uid,saved,"locked");
      setActive(null);
      setSetup(emptySetup()); setSelectedId(saved.rootId); setSelectedRevision(null); onTab("archive");
      try { applyLoaded(await loadInventories(db,orgId)); }
      catch (err) { setLoadError(err.message); }
    } catch (err) { setError("Zaključavanje nije uspjelo: " + err.message); }
    finally { setBusy(false); }
  }
  async function cancel() {
    if (busy || !active) return;
    if (!window.confirm(active.correction ? "Odustati od ispravka? Prethodna zaključana verzija ostaje nepromijenjena." : "Odustati od otvorene inventure? Radni popis i zatečeno stanje bit će izgubljeni.")) return;
    setBusy(true); setError("");
    try {
      await closeInventory(db,orgId,uid,active,"cancelled");
      setActive(null); setDirty(false); setSaveMessage("");
      try { applyLoaded(await loadInventories(db,orgId)); }
      catch (err) { setLoadError(err.message); }
    } catch (err) { setError("Odustajanje nije uspjelo: " + err.message); }
    finally { setBusy(false); }
  }
  async function selectDraft(id) {
    if (busy || id === active?.docId) return;
    if (dirty && !window.confirm("Odbaciti nespremljene izmjene?")) return;
    setBusy(true); setError(""); setSaveMessage("");
    try {
      const result = await loadInventories(db,orgId);
      const next = result.drafts.find((s) => s.docId === id);
      if (!next) throw new Error("Radna inventura više nije otvorena. Ponovno učitaj stanje.");
      setArchive(result.archive);
      setOtherDrafts(result.drafts.filter((s) => s.docId !== id));
      setActive(next); setDirty(false);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  if (tab === "assets") return dirty ? <div className="inv-notice">Radna inventura ima nespremljene izmjene. <button type="button" className="btn-secondary" onClick={() => onTab("count")}>Otvori inventuru</button></div> : null;
  if (loading) return <p>Učitavanje inventura iz Firestorea…</p>;
  if (loadError) return <div className="inv-error" role="alert">Učitavanje inventura nije uspjelo: {loadError} <button type="button" disabled={busy} onClick={reload}>Ponovno učitaj</button></div>;
  const readOnly = !!active?.correction && !canAdmin;
  return <div className="inv-report">
    <style>{REPORT_STYLES}</style>
    <div className="inv-report-bottom"><span role="status">{busy ? "Spremanje / učitavanje…" : dirty ? "Nespremljene izmjene – spremi radnu inventuru prije izlaska." : saveMessage}</span><div className="inv-actions">{tab === "count" && active && !readOnly && <button type="button" disabled={busy || !dirty} onClick={saveWorking}>Spremi radnu inventuru</button>}<button type="button" className="btn-secondary" disabled={busy} onClick={reload}>Ponovno učitaj iz baze</button></div></div>
    {otherDrafts.length > 0 && active && <label>Radne inventure <select disabled={busy} value={active.docId} onChange={(e) => selectDraft(e.target.value)}>{[active,...otherDrafts].map((s) => <option key={s.docId} value={s.docId}>{modeName(s.mode)} · {fmtDate(s.date)} · rev. {s.revision}</option>)}</select></label>}
    {tab === "archive" && error && <div className="inv-error" role="alert">{error}</div>}
    <fieldset disabled={busy} style={{ border:0, padding:0, margin:0, minWidth:0 }}>
    {tab === "count" && (!active ? <section className="inv-report-panel">
      <h3>{actualMode === "initial" ? "Zaključavanje početne inventure" : "Nova inventura"}</h3>
      <p>{actualMode === "initial" ? "Nakon što uneseš kompletnu opremu u Popis imovine, preuzmi uneseno stanje, provjeri ga i zaključaj." : "Živi popis imovine uključuje sve naknadne nabave. Prethodna zaključana inventura ostaje nepromijenjena."}</p>
      <form onSubmit={start}>
        <div className="inv-report-form">
          <label>Vrsta inventure <select value={actualMode} onChange={(e) => updateSetup("mode", e.target.value)}>
            {!hasFull && <option value="initial">Početna inventura</option>}
            {hasFull && <option value="annual">Godišnja inventura</option>}
            <option value="control">Kontrolna inventura</option>
          </select></label>
          <label>Datum inventure <input type="date" required value={setup.date} onChange={(e) => updateSetup("date", e.target.value)}/></label>
          {actualMode === "control" && <><label>Lokacija <select value={setup.scope} onChange={(e) => updateSetup("scope", e.target.value)}>
            <option value="">Cijelo društvo</option>
            {locations.filter((l) => l !== "Vozila").map((l) => <option key={l}>{l}</option>)}
            <optgroup label="Vozila"><option value="Vozila">Sva vozila</option>{vehicles.map((v) => <option key={v.id} value={"vehicle:" + v.id}>{v.label}</option>)}</optgroup>
          </select></label><label>Kategorija <select value={setup.category} onChange={(e) => updateSetup("category", e.target.value)}><option value="">Sve kategorije</option>{categories.map((c) => <option key={c}>{c}</option>)}</select></label></>}
        </div>
        {actualMode === "annual" && <div className="inv-period-info">Usporedba s posljednjom zaključanom godišnjom inventurom: <strong>{prev ? fmtDate(prev.date) + " (rev. " + (prev.revision || 1) + ")" : "Nema zaključane inventure do odabranog datuma."}</strong></div>}
        <h4>Inventurna komisija</h4>
        <div className="inv-report-form">
          {setup.commission.map((name, idx) => <label key={idx}>Član {idx + 1}<input value={name} list="inv-commission-members" placeholder="Odaberi člana ili upiši ime" onChange={(e) => updateCommission(idx, e.target.value)}/></label>)}
          <datalist id="inv-commission-members">{members.map((m) => <option key={m} value={m}/>)}</datalist>
        </div>
        <label className="inv-report-note">Napomena komisije<textarea rows={3} value={setup.note} onChange={(e) => updateSetup("note", e.target.value)}/></label>
        <div className="inv-report-bottom"><span>U živoj evidenciji: {eligible.length} aktivnih stavki.</span><button type="submit">{actualMode === "initial" ? "Preuzmi početno stanje" : "Započni inventuru"}</button></div>
        {error && <div className="inv-error" role="alert">{error}</div>}
      </form>
    </section> : <>
      <div className="inv-list-heading"><div><h3>{active.correction ? "Otključana inventura – ispravak" : modeName(active.mode) + " u tijeku"}</h3><span>{fmtDate(active.date)} · {active.scopeLabel} · {active.category || "Sve kategorije"}</span>{active.previousDate && <p>Prethodno zaključano stanje: {fmtDate(active.previousDate)} (rev. {active.previousRevision || 1})</p>}</div><div className="inv-actions">{!active.correction && <button type="button" className="btn-secondary" onClick={syncCurrent}>Osvježi iz popisa imovine</button>}<button type="button" className="btn-secondary" disabled={readOnly} onClick={cancel}>Odustani</button></div></div>
      {active.correction && <div className="inv-period-info">Mijenjaš povijesni zapisnik, a ne aktivni popis imovine. Prethodna revizija bit će sačuvana nakon ponovnog zaključavanja.</div>}
      {readOnly && <div className="inv-period-info">Samo administrator DVD-a može uređivati ispravak zaključane inventure.</div>}
      <MatchStats rows={active.rows}/>
      <fieldset disabled={readOnly} style={{ border:0, padding:0, margin:0, minWidth:0 }}>
      <CountTable rows={active.rows} onChange={changeRow} correction={!!active.correction} categories={categories} onRemove={removeCorrectionRow}/>
      {active.correction && <button type="button" className="btn-secondary" onClick={addCorrectionRow}>+ Dodaj stavku u ispravak</button>}
      <section className="inv-report-panel">
        <h4>Datum, komisija i zaključak</h4>
        <div className="inv-report-form">
          <label>Datum inventure<input type="date" value={active.date} onChange={(e) => changeActive("date", e.target.value)}/></label>
          {[0, 1, 2].map((i) => <label key={i}>Član {i + 1}<input value={active.commission[i] || ""} list="inv-active-commission" onChange={(e) => { const val = e.target.value; setActive((old) => { const commission = [0,1,2].map((j) => old.commission[j] || ""); commission[i] = val; return { ...old, commission }; }); markDirty(); }}/></label>)}
          <datalist id="inv-active-commission">{members.map((m) => <option key={m} value={m}/>)}</datalist>
        </div>
        <label className="inv-report-note">Zaključak / napomena<textarea rows={3} value={active.note} onChange={(e) => changeActive("note", e.target.value)}/></label>
        {active.correction && <label className="inv-report-note">Razlog ispravka *<textarea rows={2} value={active.correctionReason} onChange={(e) => changeActive("correctionReason", e.target.value)}/></label>}
        <div className="inv-report-bottom"><span>Zaključavanje formira neovisnu povijesnu snimku. Naknadne nabave ostaju u živoj evidenciji.</span><div className="inv-actions"><button type="button" className="btn-secondary" onClick={saveWorking}>Spremi radnu inventuru</button>{canAdmin ? <button type="button" onClick={finish}>{active.correction ? "Ponovno zaključaj inventuru" : "Zaključaj inventuru"}</button> : <span>Zaključava administrator DVD-a.</span>}</div></div>
        {error && <div className="inv-error" role="alert">{error}</div>}
      </section>
      </fieldset>
    </>)}
    {tab === "archive" && <>
      <div className="inv-list-heading"><h3>Arhiva inventura</h3><span>{archive.length} zapisnika</span></div>
      {!archive.length ? <div className="inv-report-panel inv-report-empty">Još nema zaključanih inventura.<button type="button" onClick={() => onTab("count")}>Početna inventura</button></div> : <div className="table-wrap">
        <table className="inv-archive-table"><thead><tr><th>Datum / vrsta</th><th>Obuhvat</th><th>Revizija / status</th><th>Stavki</th><th>Manjak</th><th>Višak</th><th>Akcije</th></tr></thead>
          <tbody>{archive.map((s) => { const c = counts(s.rows); const unlocked = active?.correction && active?.rootId === s.id; return <tr key={s.id}>
            <td>{fmtDate(s.date)}<small>{modeName(s.mode)}</small></td><td>{s.scopeLabel}<small>{s.category || "Sve kategorije"}</small></td><td>Rev. {s.revision || 1}<small>{unlocked ? "Otključana – ispravak u tijeku" : "Zaključana"}</small></td><td>{s.rows.length}</td><td>{c.shortage}</td><td>{c.excess}</td>
            <td><div className="inv-actions"><button type="button" className="btn-secondary" onClick={() => {setSelectedId(s.id);setSelectedRevision(null);}}>Detalji</button><button type="button" onClick={() => printSession(s)}>Ispis / PDF</button>{canAdmin && <button type="button" className="btn-secondary" disabled={!!active && !unlocked} onClick={() => unlocked ? onTab("count") : unlock(s)}>{unlocked ? "Nastavi ispravak" : "Otključaj"}</button>}</div></td>
          </tr>; })}</tbody>
        </table>
      </div>}
      {selected && <div className="inv-report-panel">
        <div className="inv-list-heading"><div><h3>Zapisnik · {fmtDate(selected.date)} · rev. {selected.revision || 1}</h3><span>{selected.scopeLabel} · {selected.category || "Sve kategorije"}</span>{selected.previousDate && <p>Usporedba s: {fmtDate(selected.previousDate)}</p>}</div><div className="inv-actions"><button type="button" className="btn-secondary" onClick={() => setSelectedId(null)}>Zatvori detalje</button><button type="button" onClick={() => printSession(selected)}>Ispis / PDF</button></div></div>
        {record?.versions?.length > 0 && <div className="inv-period-info"><label>Prethodne revizije: <select value={selectedRevision ?? ""} onChange={(e) => setSelectedRevision(e.target.value ? Number(e.target.value) : null)}><option value="">Posljednja zaključana revizija</option>{record.versions.map((v) => <option key={v.revision} value={v.revision}>Revizija {v.revision}</option>)}</select></label></div>}
        <MatchStats rows={selected.rows}/>
        <CountTable rows={selected.rows} locked/>
        <p><strong>Komisija:</strong> {selected.commission.join(", ")}</p><p><strong>Zaključak:</strong> {selected.note || "—"}</p>{selected.correctionReason && <p><strong>Razlog ispravka:</strong> {selected.correctionReason}</p>}
      </div>}
    </>}
    </fieldset>
  </div>;
}

const REPORT_STYLES = `
.inv-report h3 { margin: 0 0 6px; font-size: 18px; }
.inv-report h4 { margin: 18px 0 10px; font-size: 15px; }
.inv-report-panel { border: 1px solid var(--ft-line-e5e5e5,#e5e5e5); border-radius: 8px; padding: 16px; margin: 16px 0; }
.inv-report-form { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 12px; margin-top: 12px; }
.inv-report-form label,.inv-report-note { display: grid; gap: 6px; font-size: 13px; font-weight: 600; min-width: 0; }
.inv-report-note { margin-top: 14px; }
.inv-report .inv-report-form input,.inv-report .inv-report-form select,.inv-report textarea { width: 100%; min-width: 0; font-weight: 400; }
.inv-report-bottom { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 16px; font-size: 13px; color: var(--ft-text-666666,#666); }
.inv-report-stats { display: grid; grid-template-columns: repeat(5,minmax(0,1fr)); gap: 10px; margin: 16px 0; }
.inv-report-stats > div { background: var(--ft-bg-f2f2f2,#f2f2f2); padding: 12px; border-radius: 6px; display: grid; gap: 5px; }
.inv-report-stats > div.inv-danger { background: var(--ft-bg-fcebea,#fcebea); }
.inv-report-stats > div.inv-good { background: var(--ft-bg-e9f5ec,#e9f5ec); }
.inv-report-stats > div.inv-warning { background: var(--ft-bg-fff3da,#fff3da); }
.inv-report-stats strong { font-size: 23px; }
.inv-period-info { background: var(--ft-bg-f5f5f5,#f5f5f5); padding: 10px 12px; border: 1px solid var(--ft-line-e8e8e8,#e8e8e8); border-radius: 6px; margin: 12px 0; font-size: 13px; }
.inv-report .inv-count-table { min-width: 1070px; font-size: 13px; }
.inv-cell-edit { display: grid; gap: 5px; min-width: 125px; }
.inv-new-item { color: var(--ft-text-26713c,#26713c) !important; }
.inv-inactive-item { color: var(--ft-text-a52822,#a52822) !important; }
.inv-archive-table small { display: block; color: var(--ft-text-777777,#777); font-size: 12px; margin-top: 3px; }
.inv-report .inv-count-table input,.inv-report .inv-count-table select { min-width: 0; width: 100%; padding: 7px; font-size: 13px; }
.inv-report .inv-count-table input[type=number] { width: 82px; }
.inv-report .inv-count-table select { min-width: 130px; }
.inv-report .inv-count-table small { display: block; color: var(--ft-text-777777,#777); margin-bottom: 2px; }
.inv-report .inv-diff { white-space: nowrap; font-weight: 600; border-radius: 5px; padding: 4px 6px; }
.inv-report-empty { padding: 30px; text-align: center; display: grid; justify-items: center; gap: 14px; color: var(--ft-text-666666,#666); }
.inv-report-panel p { margin: 12px 0 0; font-size: 13px; }
@media (max-width: 950px) { .inv-report-form { grid-template-columns: 1fr 1fr; } .inv-report-stats { grid-template-columns: repeat(2, minmax(0,1fr)); } }
@media (max-width: 650px) { .inv-report-form { grid-template-columns: 1fr; } }
`;
