// src/pages/IzvjestajiSjednica.jsx
import { useEffect, useMemo, useState } from "react";
import DatePicker, { registerLocale } from "react-datepicker";
import hr from "date-fns/locale/hr";
import "react-datepicker/dist/react-datepicker.css";

import useActiveOrg from "../hooks/useActiveOrg";
import { IzvjestajiSjednicaAPI } from "../services/db";

registerLocale("hr", hr);

/* datum -> "YYYY-MM-DD" */
function toYMD(date) {
  if (!date) return "";
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function fromYMD(ymd) {
  if (!ymd) return null;
  const [y, m, d] = String(ymd).split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

export default function IzvjestajiSjednica({ clanovi = [] }) {
  const { orgId } = useActiveOrg();

  const [rows, setRows] = useState([]);
  const [lastError, setLastError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);

  // forma
  const [datum, setDatum] = useState(new Date());
  const [naslov, setNaslov] = useState("");
  const [mjesto, setMjesto] = useState("");
  const [predsjedava, setPredsjedava] = useState("");
  const [zapisnicar, setZapisnicar] = useState("");
  const [prisutniIds, setPrisutniIds] = useState([]);
  const [dnevniRed, setDnevniRed] = useState("");
  const [zakljucci, setZakljucci] = useState("");

  // realtime subscribe
  useEffect(() => {
    if (!orgId) return;
    let unsub;
    (async () => {
      try {
        unsub = await IzvjestajiSjednicaAPI.subscribe(setRows, [["orgId", "==", orgId]]);
      } catch (err) {
        console.error("subscribe izvjestajiSjednica error:", err);
        setLastError(err?.message || String(err));
      }
    })();
    return () => unsub && unsub();
  }, [orgId]);

  // ESC zatvara modal
  useEffect(() => {
    const onEsc = (e) => {
      if (e.key === "Escape") {
        if (showForm) {
          resetForm();
          setShowForm(false);
        }
      }
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [showForm]);

  const resetForm = () => {
    setEditId(null);
    setDatum(new Date());
    setNaslov("");
    setMjesto("");
    setPredsjedava("");
    setZapisnicar("");
    setPrisutniIds([]);
    setDnevniRed("");
    setZakljucci("");
    setLastError("");
  };

  const requiredOk = !!naslov.trim() && !!toYMD(datum);

  const togglePrisutni = (id) => {
    setPrisutniIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const dodaj = async () => {
    if (!orgId) return alert("Nema odabranog DVD-a (orgId).");
    if (!requiredOk) return;

    const payload = {
      orgId,
      datumYMD: toYMD(datum),
      naslov: naslov.trim(),
      mjesto: mjesto.trim() || "",
      predsjedava: predsjedava.trim() || "",
      zapisnicar: zapisnicar.trim() || "",
      prisutniIds: prisutniIds.slice(),
      dnevniRed: dnevniRed.trim() || "",
      zakljucci: zakljucci.trim() || "",
    };

    try {
      await IzvjestajiSjednicaAPI.create(payload);
      resetForm();
      setShowForm(false);
    } catch (err) {
      console.error("create izvjestaj error:", err);
      setLastError(err?.message || String(err));
    }
  };

  const spremi = async () => {
    if (!orgId) return alert("Nema odabranog DVD-a (orgId).");
    if (!editId) return;
    if (!requiredOk) return;

    const payload = {
      orgId,
      datumYMD: toYMD(datum),
      naslov: naslov.trim(),
      mjesto: mjesto.trim() || "",
      predsjedava: predsjedava.trim() || "",
      zapisnicar: zapisnicar.trim() || "",
      prisutniIds: prisutniIds.slice(),
      dnevniRed: dnevniRed.trim() || "",
      zakljucci: zakljucci.trim() || "",
    };

    try {
      await IzvjestajiSjednicaAPI.update(editId, payload);
      resetForm();
      setShowForm(false);
    } catch (err) {
      console.error("update izvjestaj error:", err);
      setLastError(err?.message || String(err));
    }
  };

  const uredi = (id) => {
    const r = rows.find((x) => x.id === id);
    if (!r) return;

    setEditId(id);
    setDatum(fromYMD(r.datumYMD) || new Date());
    setNaslov(r.naslov || "");
    setMjesto(r.mjesto || "");
    setPredsjedava(r.predsjedava || "");
    setZapisnicar(r.zapisnicar || "");
    setPrisutniIds(Array.isArray(r.prisutniIds) ? r.prisutniIds : []);
    setDnevniRed(r.dnevniRed || "");
    setZakljucci(r.zakljucci || "");

    setShowForm(true);
  };

  const obrisi = async (id) => {
    if (!window.confirm("Sigurno obrisati izvještaj?")) return;
    try {
      await IzvjestajiSjednicaAPI.remove(id);
    } catch (err) {
      console.error("remove izvjestaj error:", err);
      setLastError(err?.message || String(err));
    }
  };

  const filtered = useMemo(() => rows, [rows]);

  const clanLabel = (id) => {
    const c = (clanovi || []).find((x) => x.id === id);
    return c ? `${c.ime} ${c.prezime}` : id;
  };

  return (
    <div className="page">
      <h2>Izvještaji sjednica</h2>

      {lastError && (
        <div
          style={{
            background: "#ffe6e6",
            border: "1px solid #ffb3b3",
            color: "#900",
            padding: "8px 12px",
            borderRadius: 6,
            marginBottom: 12,
          }}
        >
          <b>Greška:</b> {lastError}
        </div>
      )}

      {filtered.length === 0 && (
        <div className="info">
          Nema izvještaja. Klikni <b>Dodaj izvještaj</b>.
        </div>
      )}

      <button onClick={() => setShowForm(true)}>Dodaj izvještaj</button>

      <div className="table-wrap" style={{ marginTop: 12 }}>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Datum</th>
              <th>Naslov</th>
              <th>Mjesto</th>
              <th>Prisutnih</th>
              <th>Akcije</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r, i) => (
              <tr key={r.id}>
                <td>{i + 1}</td>
                <td>{r.datumYMD || "—"}</td>
                <td>{r.naslov || "—"}</td>
                <td>{r.mjesto || "—"}</td>
                <td>{Array.isArray(r.prisutniIds) ? r.prisutniIds.length : 0}</td>
                <td>
                  <div className="actions">
                    <button className="btn-secondary" onClick={() => uredi(r.id)}>
                      Uredi
                    </button>
                    <button className="btn-danger" onClick={() => obrisi(r.id)}>
                      Obriši
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6}>Nema unosa.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Modal forma */}
      {showForm && (
        <div
          className="modal-overlay"
          onClick={() => {
            resetForm();
            setShowForm(false);
          }}
        >
          <div className="modal modal-wide" onClick={(e) => e.stopPropagation()}>
            <h3>{editId ? "Uredi izvještaj" : "Dodaj izvještaj"}</h3>

            <div className="modal-body">
              <div className="grid-2">
                <div className="form-col">
                  <label>Datum (obavezno)</label>
                  <DatePicker
                    selected={datum}
                    onChange={(d) => setDatum(d)}
                    dateFormat="dd.MM.yyyy"
                    locale="hr"
                    withPortal
                    portalId="root"
                    popperClassName="react-datepicker-popper"
                  />
                </div>

                <div className="form-col">
                  <label>Naslov (obavezno)</label>
                  <input
                    type="text"
                    value={naslov}
                    onChange={(e) => setNaslov(e.target.value)}
                    placeholder="npr. Sjednica UO"
                  />
                </div>

                <div className="form-col">
                  <label>Mjesto</label>
                  <input
                    type="text"
                    value={mjesto}
                    onChange={(e) => setMjesto(e.target.value)}
                    placeholder="npr. Vatrogasni dom"
                  />
                </div>

                <div className="form-col">
                  <label>Predsjedava</label>
                  <input
                    type="text"
                    value={predsjedava}
                    onChange={(e) => setPredsjedava(e.target.value)}
                    placeholder="npr. Zapovjednik"
                  />
                </div>

                <div className="form-col">
                  <label>Zapisničar</label>
                  <input
                    type="text"
                    value={zapisnicar}
                    onChange={(e) => setZapisnicar(e.target.value)}
                    placeholder="npr. Tajnik"
                  />
                </div>
              </div>

              <section className="card" style={{ marginTop: 10 }}>
                <div className="card-title">Prisutni</div>
                <div className="chips-grid">
                  {(clanovi || []).map((c) => {
                    const selected = prisutniIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={`chip ${selected ? "is-selected" : ""}`}
                        onClick={() => togglePrisutni(c.id)}
                        aria-pressed={selected}
                        title={`${c.ime} ${c.prezime}`}
                      >
                        {c.ime} {c.prezime}
                      </button>
                    );
                  })}
                  {(clanovi || []).length === 0 && (
                    <div className="picker-empty" style={{ width: "100%" }}>
                      Nema članova za odabir.
                    </div>
                  )}
                </div>
                {prisutniIds.length > 0 && (
                  <div style={{ marginTop: 6, fontSize: 12, color: "#666" }}>
                    Odabrano: {prisutniIds.map(clanLabel).join(", ")}
                  </div>
                )}
              </section>

              <div className="form-col" style={{ marginTop: 10 }}>
                <label>Dnevni red</label>
                <textarea value={dnevniRed} onChange={(e) => setDnevniRed(e.target.value)} rows={5} />
              </div>

              <div className="form-col" style={{ marginTop: 10 }}>
                <label>Zaključci</label>
                <textarea value={zakljucci} onChange={(e) => setZakljucci(e.target.value)} rows={5} />
              </div>

              <div className="form-row" style={{ marginTop: 10 }}>
                {editId ? (
                  <button onClick={spremi} disabled={!requiredOk}>
                    Spremi izmjene
                  </button>
                ) : (
                  <button onClick={dodaj} disabled={!requiredOk}>
                    Spremi
                  </button>
                )}
                <button
                  className="btn-secondary"
                  onClick={() => {
                    resetForm();
                    setShowForm(false);
                  }}
                >
                  Odustani
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}