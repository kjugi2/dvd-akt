// FireTrack – probna provedba inventure i ispis izvještaja
import { useMemo, useState } from "react";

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
const emptySetup = () => ({ date: today(), scope: "", category: "", commission: ["", "", ""], note: "" });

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
    "<div class='org'>" + esc(orgName || "Vatrogasno društvo") + "</div><h1>" + esc(title) + "</h1><div class='mark'>PROBNI IZVJEŠTAJ – TESTNI PODACI</div><div class='meta'>" + meta + "</div>" +
    summary + table + extra + "<div class='footer'>FireTrack · Evidencija imovine · Probni prikaz</div></body></html>");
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
    metadata: [["Datum inventure", fmtDate(session.date)], ["Obuhvat", session.scopeLabel], ["Kategorija", session.category || "Sve kategorije"], ["Inventurna komisija", session.commission.join(", ") || "—"]],
    summary,
    headings: ["Inv. broj", "Naziv", "Lokacija / pozicija", "Evid.", "Zatečeno", "Razlika", "JM", "Zatečeno stanje", "Napomena"],
    rows: session.rows.map((r) => {
      const diff = discrepancy(r);
      return [reportCell(r.inv), reportCell(r.naziv), reportCell([r.locationLabel, r.podlokacija].filter(Boolean).join(" / ")),
        reportCell(humanQty(r.kolicina), "num"), reportCell(humanQty(r.actual), "num"),
        reportCell(signedQty(diff), "num" + (diff < 0 ? " minus" : diff > 0 ? " plus" : "")),
        reportCell(r.jedinica), reportCell(r.actualCondition), reportCell(r.actualNote)];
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

function CountTable({ rows, onChange, locked = false }) {
  return <div className="table-wrap inv-count-wrap"><table className="inv-count-table">
    <thead><tr><th>Inv. broj / naziv</th><th>Lokacija / pozicija</th><th>Evid.</th><th>Zatečeno</th><th>Razlika</th><th>Stanje</th><th>Napomena</th></tr></thead>
    <tbody>{rows.map((r) => {
      const diff = discrepancy(r);
      return <tr key={r.id}>
        <td><small>{r.inv || "—"}</small><strong>{r.naziv}</strong></td>
        <td>{r.locationLabel}{r.podlokacija && <small>{r.podlokacija}</small>}</td>
        <td className="inv-qty">{humanQty(r.kolicina)} <small>{r.jedinica}</small></td>
        <td>{locked ? humanQty(r.actual) : <input type="number" min="0" step={["kom", "par", "komplet"].includes(r.jedinica) ? "1" : "any"} value={r.actual} placeholder="—" onChange={(e) => onChange(r.id, "actual", e.target.value)} aria-label={"Zatečena količina: " + r.naziv}/>}</td>
        <td><span className={diff < 0 ? "inv-diff inv-danger" : diff > 0 ? "inv-diff inv-good" : "inv-diff"}>{signedQty(diff)}</span></td>
        <td>{locked ? r.actualCondition : <select value={r.actualCondition} onChange={(e) => onChange(r.id, "actualCondition", e.target.value)} aria-label={"Zatečeno stanje: " + r.naziv}><option value="">Odaberi…</option>{STANJA.map((s) => <option key={s}>{s}</option>)}</select>}</td>
        <td>{locked ? r.actualNote || "—" : <input type="text" value={r.actualNote} placeholder="Napomena…" onChange={(e) => onChange(r.id, "actualNote", e.target.value)} aria-label={"Napomena: " + r.naziv}/>}</td>
      </tr>;
    })}</tbody>
  </table></div>;
}

export default function InventuraIzvjestaji({ tab, onTab, items, categories, locations, vehicles, locationName, orgName, clanovi }) {
  const [setup, setSetup] = useState(emptySetup);
  const [active, setActive] = useState(null);
  const [archive, setArchive] = useState([]);
  const [selectedId, setSelectedId] = useState(null);
  const [error, setError] = useState("");
  const selected = archive.find((s) => s.id === selectedId);
  const members = useMemo(() => [...new Set((clanovi || []).map((c) => [c.ime, c.prezime].filter(Boolean).join(" ")).filter(Boolean))].sort((a, b) => a.localeCompare(b, "hr")), [clanovi]);
  const eligible = items.filter((r) => r.status !== "Rashodovano" && (!setup.category || r.kategorija === setup.category)
    && (!setup.scope || (setup.scope.startsWith("vehicle:") ? r.lokacija === "Vozila" && r.voziloId === setup.scope.slice(8) : r.lokacija === setup.scope)));
  const scopeLabel = !setup.scope ? "Cijelo društvo" : setup.scope.startsWith("vehicle:") ? vehicles.find((v) => v.id === setup.scope.slice(8))?.label || "Vozilo nije dostupno" : setup.scope;
  const updateSetup = (key, value) => { setSetup((old) => ({ ...old, [key]: value })); setError(""); };
  const updateCommission = (idx, value) => { setSetup((old) => ({ ...old, commission: old.commission.map((c, i) => i === idx ? value : c) })); setError(""); };
  function start(e) {
    e.preventDefault();
    if (!setup.date || !eligible.length) return setError("Odaberi datum i obuhvat koji sadrži barem jednu stavku.");
    setActive({
      id: crypto.randomUUID(), date: setup.date, orgName, scopeLabel, category: setup.category,
      commission: setup.commission.map((s) => s.trim()).filter(Boolean), note: setup.note.trim(),
      rows: eligible.map((r) => ({ ...r, locationLabel: locationName(r), actual: "", actualCondition: "", actualNote: "" })),
    });
    setError("");
  }
  function changeRow(id, key, value) {
    setActive((old) => ({ ...old, rows: old.rows.map((r) => r.id === id ? { ...r, [key]: value } : r) }));
    setError("");
  }
  function finish() {
    const invalid = active.rows.find((r) => r.actual === "" || !Number.isFinite(Number(r.actual)) || Number(r.actual) < 0
      || (["kom", "par", "komplet"].includes(r.jedinica) && !Number.isInteger(Number(r.actual))) || !r.actualCondition);
    if (invalid) return setError("Provjeri količinu i stanje za stavku: " + invalid.naziv + ". Popuni svaku stavku prije završetka.");
    const commission = active.commission.map((c) => (c || "").trim()).filter(Boolean);
    if (!commission.length) return setError("Upiši barem jednog člana komisije prije završetka.");
    if (!window.confirm("Zaključiti ovu probnu inventuru? Zatečene količine neće automatski mijenjati popis imovine.")) return;
    const closed = { ...active, commission, completedAt: new Date().toISOString(), rows: active.rows.map((r) => ({ ...r, actual: Number(r.actual) })) };
    setArchive((old) => [closed, ...old]);
    setSelectedId(closed.id);
    setActive(null);
    setSetup(emptySetup());
    setError("");
    onTab("archive");
  }
  function cancel() {
    if (!window.confirm("Odustati od ove probne inventure? Uneseno popisano stanje bit će izgubljeno.")) return;
    setActive(null); setError("");
  }

  if (tab === "assets") return null;
  return <div className="inv-report">
    <style>{REPORT_STYLES}</style>
    {tab === "count" && (!active ? <section className="inv-report-panel">
      <h3>Nova inventura</h3>
      <form onSubmit={start}>
        <div className="inv-report-form">
          <label>Datum inventure <input type="date" required value={setup.date} onChange={(e) => updateSetup("date", e.target.value)}/></label>
          <label>Lokacija <select value={setup.scope} onChange={(e) => updateSetup("scope", e.target.value)}>
            <option value="">Cijelo društvo</option>
            {locations.filter((l) => l !== "Vozila").map((l) => <option key={l}>{l}</option>)}
            <optgroup label="Vozila"><option value="Vozila">Sva vozila</option>{vehicles.map((v) => <option key={v.id} value={"vehicle:" + v.id}>{v.label}</option>)}</optgroup>
          </select></label>
          <label>Kategorija <select value={setup.category} onChange={(e) => updateSetup("category", e.target.value)}><option value="">Sve kategorije</option>{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
        </div>
        <h4>Inventurna komisija</h4>
        <div className="inv-report-form">
          {setup.commission.map((name, idx) => <label key={idx}>Član {idx + 1}<input value={name} list="inv-commission-members" placeholder="Odaberi člana ili upiši ime" onChange={(e) => updateCommission(idx, e.target.value)}/></label>)}
          <datalist id="inv-commission-members">{members.map((m) => <option key={m} value={m}/>)}</datalist>
        </div>
        <label className="inv-report-note">Napomena komisije<textarea rows={3} value={setup.note} onChange={(e) => updateSetup("note", e.target.value)}/></label>
        <div className="inv-report-bottom"><span>Obuhvaćeno {eligible.length} aktivnih inventarskih stavki.</span><button type="submit" disabled={!eligible.length}>Započni inventuru</button></div>
        {error && <div className="inv-error" role="alert">{error}</div>}
      </form>
    </section> : <>
      <div className="inv-list-heading"><div><h3>Inventura u tijeku</h3><span>{fmtDate(active.date)} · {active.scopeLabel} · {active.category || "Sve kategorije"}</span></div><button type="button" className="btn-secondary" onClick={cancel}>Odustani</button></div>
      <MatchStats rows={active.rows}/>
      <CountTable rows={active.rows} onChange={changeRow}/>
      <section className="inv-report-panel">
        <h4>Komisija i zaključak</h4>
        <div className="inv-report-form">
          {[0, 1, 2].map((i) => <label key={i}>Član {i + 1}<input value={active.commission[i] || ""} list="inv-active-commission" onChange={(e) => { const val = e.target.value; setActive((old) => { const commission = [...old.commission]; commission[i] = val; return { ...old, commission }; }); setError(""); }}/></label>)}
          <datalist id="inv-active-commission">{members.map((m) => <option key={m} value={m}/>)}</datalist>
        </div>
        <label className="inv-report-note">Zaključak / napomena<textarea rows={3} value={active.note} onChange={(e) => setActive((old) => ({ ...old, note: e.target.value }))}/></label>
        <div className="inv-report-bottom"><span>Završetak sprema probni zapisnik, bez automatskih izmjena imovine.</span><button type="button" onClick={finish}>Završi inventuru</button></div>
        {error && <div className="inv-error" role="alert">{error}</div>}
      </section>
    </>)}
    {tab === "archive" && <>
      <div className="inv-list-heading"><h3>Arhiva inventura</h3><span>{archive.length} provedenih</span></div>
      {!archive.length ? <div className="inv-report-panel inv-report-empty">Još nema provedenih probnih inventura.<button type="button" onClick={() => onTab("count")}>Nova inventura</button></div> : <div className="table-wrap">
        <table className="inv-archive-table"><thead><tr><th>Datum</th><th>Obuhvat</th><th>Kategorija</th><th>Stavki</th><th>Manjak</th><th>Višak</th><th>Akcije</th></tr></thead>
          <tbody>{archive.map((s) => { const c = counts(s.rows); return <tr key={s.id}>
            <td>{fmtDate(s.date)}</td><td>{s.scopeLabel}</td><td>{s.category || "Sve kategorije"}</td><td>{s.rows.length}</td><td>{c.shortage}</td><td>{c.excess}</td>
            <td><div className="inv-actions"><button type="button" className="btn-secondary" onClick={() => setSelectedId(s.id)}>Detalji</button><button type="button" onClick={() => printSession(s)}>Ispis / PDF</button></div></td>
          </tr>; })}</tbody>
        </table>
      </div>}
      {selected && <div className="inv-report-panel">
        <div className="inv-list-heading"><div><h3>Zapisnik · {fmtDate(selected.date)}</h3><span>{selected.scopeLabel} · {selected.category || "Sve kategorije"}</span></div><div className="inv-actions"><button type="button" className="btn-secondary" onClick={() => setSelectedId(null)}>Zatvori detalje</button><button type="button" onClick={() => printSession(selected)}>Ispis / PDF</button></div></div>
        <MatchStats rows={selected.rows}/>
        <CountTable rows={selected.rows} locked/>
        <p><strong>Komisija:</strong> {selected.commission.join(", ")}</p><p><strong>Zaključak:</strong> {selected.note || "—"}</p>
      </div>}
    </>}
  </div>;
}

const REPORT_STYLES = `
.inv-report h3 { margin: 0 0 6px; font-size: 18px; }
.inv-report h4 { margin: 18px 0 10px; font-size: 15px; }
.inv-report-panel { border: 1px solid #e5e5e5; border-radius: 8px; padding: 16px; margin: 16px 0; }
.inv-report-form { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 12px; margin-top: 12px; }
.inv-report-form label,.inv-report-note { display: grid; gap: 6px; font-size: 13px; font-weight: 600; min-width: 0; }
.inv-report-note { margin-top: 14px; }
.inv-report .inv-report-form input,.inv-report .inv-report-form select,.inv-report textarea { width: 100%; min-width: 0; font-weight: 400; }
.inv-report-bottom { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 16px; font-size: 13px; color: #666; }
.inv-report-stats { display: grid; grid-template-columns: repeat(5,minmax(0,1fr)); gap: 10px; margin: 16px 0; }
.inv-report-stats > div { background: #f2f2f2; padding: 12px; border-radius: 6px; display: grid; gap: 5px; }
.inv-report-stats > div.inv-danger { background: #fcebea; }
.inv-report-stats > div.inv-good { background: #e9f5ec; }
.inv-report-stats > div.inv-warning { background: #fff3da; }
.inv-report-stats strong { font-size: 23px; }
.inv-report .inv-count-table { min-width: 950px; font-size: 13px; }
.inv-report .inv-count-table input,.inv-report .inv-count-table select { min-width: 0; width: 100%; padding: 7px; font-size: 13px; }
.inv-report .inv-count-table input[type=number] { width: 82px; }
.inv-report .inv-count-table select { min-width: 130px; }
.inv-report .inv-count-table small { display: block; color: #777; margin-bottom: 2px; }
.inv-report .inv-diff { white-space: nowrap; font-weight: 600; border-radius: 5px; padding: 4px 6px; }
.inv-report-empty { padding: 30px; text-align: center; display: grid; justify-items: center; gap: 14px; color: #666; }
.inv-report-panel p { margin: 12px 0 0; font-size: 13px; }
@media (max-width: 950px) { .inv-report-form { grid-template-columns: 1fr 1fr; } .inv-report-stats { grid-template-columns: repeat(2, minmax(0,1fr)); } }
@media (max-width: 650px) { .inv-report-form { grid-template-columns: 1fr; } }
`;
