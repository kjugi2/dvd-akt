// src/pages/PregledOpremeAtesti.jsx
import { useEffect, useMemo, useState } from "react";
import DatePicker, { registerLocale } from "react-datepicker";
import hr from "date-fns/locale/hr";
import "react-datepicker/dist/react-datepicker.css";

import useActiveOrg from "../hooks/useActiveOrg";
import { AtestiAPI } from "../services/db";

registerLocale("hr", hr);

/* ===== Helperi ===== */
function toYMD(date) {
  if (!date) return "";
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function fromYMD(str) {
  if (!str) return null;
  const [y, m, d] = String(str).split("-").map((n) => parseInt(n, 10));
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}
function daysBetween(a, b) {
  const ms = 24 * 60 * 60 * 1000;
  const d1 = new Date(a.getFullYear(), a.getMonth(), a.getDate());
  const d2 = new Date(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((d2 - d1) / ms);
}
function statusForValidTo(validToYMD) {
  if (!validToYMD) return { key: "none", label: "Bez datuma", tone: "muted" };
  const d = fromYMD(validToYMD);
  if (!d) return { key: "none", label: "Bez datuma", tone: "muted" };
  const today = new Date();
  const diff = daysBetween(today, d);
  if (diff < 0) return { key: "expired", label: "Istekao", tone: "danger" };
  if (diff <= 30) return { key: "soon", label: `Ističe za ${diff} d`, tone: "warn" };
  return { key: "ok", label: `OK (${diff} d)`, tone: "ok" };
}

function fmtDec(val) {
  if (val === null || val === undefined) return "";
  const s = String(val).trim().replace(",", ".");
  return s;
}
function asNum(val) {
  const n = parseFloat(fmtDec(val));
  return Number.isFinite(n) ? n : null;
}

/* ===== Vrste + kategorije ===== */
const TYPES = {
  APARAT: "Vatrogasni aparat",
  IA_KOMPLET: "Izolacijski aparat – komplet",
  IA_NOSAC: "Nosač za IA",
  IA_MASKA: "Maska za IA",
  IA_AUTOMAT: "Plućni automat",
  IA_BOCA: "Boca za IA",
  OSTALO: "Ostalo",
};

const ALL_TYPES = [
  TYPES.APARAT,
  TYPES.IA_KOMPLET,
  TYPES.IA_NOSAC,
  TYPES.IA_MASKA,
  TYPES.IA_AUTOMAT,
  TYPES.IA_BOCA,
  TYPES.OSTALO,
];

function groupForType(type) {
  if (type === TYPES.APARAT) return "Vatrogasni aparati";
  if (
    type === TYPES.IA_KOMPLET ||
    type === TYPES.IA_NOSAC ||
    type === TYPES.IA_MASKA ||
    type === TYPES.IA_AUTOMAT ||
    type === TYPES.IA_BOCA
  )
    return "Izolacijska oprema (IA)";
  return "Ostalo";
}

const GROUP_ORDER = ["Vatrogasni aparati", "Izolacijska oprema (IA)", "Ostalo"];

/* ===== Modal ===== */
function Modal({ open, onClose, title, children, maxWidth = 900 }) {
  if (!open) return null;
  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth,
          background: "#fff",
          color: "#000",
          borderRadius: 12,
          boxShadow: "0 10px 30px rgba(0,0,0,0.3)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            padding: "14px 18px",
            borderBottom: "1px solid #eee",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>{title}</h3>
          <button
            onClick={onClose}
            style={{
              background: "transparent",
              border: "1px solid #ccc",
              color: "#000",
              padding: "6px 10px",
              borderRadius: 8,
              cursor: "pointer",
            }}
          >
            ✕
          </button>
        </div>
        <div style={{ padding: 18 }}>{children}</div>
      </div>
    </div>
  );
}

/* ===== Glavna stranica ===== */
export default function PregledOpremeAtesti() {
  const { orgId, orgName } = useActiveOrg();

  const [items, setItems] = useState([]);

  const [openModal, setOpenModal] = useState(false);
  const [editItem, setEditItem] = useState(null);

  // common form
  const [fVrsta, setFVrsta] = useState(TYPES.APARAT);
  const [fNaziv, setFNaziv] = useState(""); // user label, optional
  const [fProizvodac, setFProizvodac] = useState("");
  const [fGodina, setFGodina] = useState("");
  const [fSerijski, setFSerijski] = useState("");
  const [fAtestDatum, setFAtestDatum] = useState(new Date());
  const [fVrijediDo, setFVrijediDo] = useState(null);

  // aparati
  const [fAparatTip, setFAparatTip] = useState("S"); // S / P / CO2
  const [fAparatKg, setFAparatKg] = useState(""); // 9, 6, 5...

  // boca
  const [fBocaTip, setFBocaTip] = useState("kompozitna"); // čelična / kompozitna
  const [fBocaVol, setFBocaVol] = useState(""); // 6.8

  // filteri
  const [q, setQ] = useState("");
  const [fStatus, setFStatus] = useState("Svi");
  const [fVrstaFilter, setFVrstaFilter] = useState("Sve");

  useEffect(() => {
    if (!orgId) return;

    let unsub;
    (async () => {
      unsub = await AtestiAPI.subscribe(orgId, setItems);
    })();

    return () => unsub && unsub();
  }, [orgId]);

  useEffect(() => {
    const onEsc = (e) => {
      if (e.key === "Escape") {
        setOpenModal(false);
        setEditItem(null);
      }
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, []);

  function resetForm() {
    setFVrsta(TYPES.APARAT);
    setFNaziv("");
    setFProizvodac("");
    setFGodina("");
    setFSerijski("");
    setFAtestDatum(new Date());
    setFVrijediDo(null);

    setFAparatTip("S");
    setFAparatKg("");

    setFBocaTip("kompozitna");
    setFBocaVol("");
  }

  function openAdd() {
    setEditItem(null);
    resetForm();
    setOpenModal(true);
  }

  function openEdit(item) {
    setEditItem(item);

    setFVrsta(item.vrsta || TYPES.OSTALO);
    setFNaziv(item.naziv || "");
    setFProizvodac(item.proizvodac || "");
    setFGodina(item.godinaProizvodnje || "");
    setFSerijski(item.serijskiBroj || "");
    setFAtestDatum(fromYMD(item.atestDatumYMD) || new Date());
    setFVrijediDo(fromYMD(item.vrijediDoYMD) || null);

    // aparati
    setFAparatTip(item.aparatTip || "S");
    setFAparatKg(item.aparatKg || "");

    // boca
    setFBocaTip(item.bocaTip || "kompozitna");
    setFBocaVol(item.bocaVolumenL || "");
    setOpenModal(true);
  }

  function computedLabel() {
    // what we show as "Naziv" in table
    const base = (fNaziv || "").trim();

    if (fVrsta === TYPES.APARAT) {
      const tip = (fAparatTip || "").trim();
      const kg = fmtDec(fAparatKg);
      const code = tip && kg ? `${tip}-${kg}` : tip ? `${tip}-?` : "Aparat";
      return base ? `${base} (${code})` : `Vatrogasni aparat (${code})`;
    }

    if (fVrsta === TYPES.IA_BOCA) {
      const tip = (fBocaTip || "").trim();
      const vol = fmtDec(fBocaVol);
      const code = vol ? `${vol}L` : "?L";
      const niceTip = tip === "celicna" ? "čelična" : tip === "kompozitna" ? "kompozitna" : tip;
      return base ? `${base} (${niceTip}, ${code})` : `Boca za IA (${niceTip}, ${code})`;
    }

    // others
    if (base) return base;
    return fVrsta || "Oprema";
  }

  async function save() {
    if (!orgId) {
      alert("Nema odabranog DVD-a (orgId).");
      return;
    }

    const vrsta = fVrsta || TYPES.OSTALO;

    // validate special types
    if (vrsta === TYPES.APARAT) {
      const kg = asNum(fAparatKg);
      if (!fAparatTip) {
        alert("Odaberi tip aparata (S/P/CO2).");
        return;
      }
      if (!kg || kg <= 0) {
        alert("Upiši kilažu aparata (npr. 9 ili 5).");
        return;
      }
    }

    if (vrsta === TYPES.IA_BOCA) {
      const vol = asNum(fBocaVol);
      if (!fBocaTip) {
        alert("Odaberi tip boce (čelična/kompozitna).");
        return;
      }
      if (!vol || vol <= 0) {
        alert("Upiši volumen boce u L (npr. 6.8).");
        return;
      }
    }

    const payload = {
      // common
      vrsta,
      kategorija: groupForType(vrsta),
      naziv: computedLabel(),
      nazivRaw: (fNaziv || "").trim(), // optional, čisto da imaš original
      proizvodac: (fProizvodac || "").trim(),
      godinaProizvodnje: String(fGodina || "").trim(),
      serijskiBroj: (fSerijski || "").trim(),
      atestDatumYMD: toYMD(fAtestDatum),
      vrijediDoYMD: toYMD(fVrijediDo),

      // aparat extra
      aparatTip: vrsta === TYPES.APARAT ? (fAparatTip || "").trim() : "",
      aparatKg: vrsta === TYPES.APARAT ? fmtDec(fAparatKg) : "",

      // boca extra
      bocaTip: vrsta === TYPES.IA_BOCA ? (fBocaTip || "").trim() : "",
      bocaVolumenL: vrsta === TYPES.IA_BOCA ? fmtDec(fBocaVol) : "",
    };

    try {
      if (editItem) {
        await AtestiAPI.update(orgId, editItem.id, payload);
      } else {
        await AtestiAPI.create(orgId, payload);
      }
      setOpenModal(false);
      setEditItem(null);
      resetForm();
    } catch (err) {
      console.error("Greška spremanja:", err);
      alert("Greška spremanja: " + (err?.message || String(err)));
    }
  }

  async function remove(id) {
    if (!orgId) {
      alert("Nema odabranog DVD-a (orgId).");
      return;
    }
    if (!window.confirm("Obrisati ovu opremu/atest?")) return;
    try {
      await AtestiAPI.remove(orgId, id);
    } catch (err) {
      console.error("Greška brisanja:", err);
      alert("Greška brisanja: " + (err?.message || String(err)));
    }
  }

  const filtered = useMemo(() => {
    const qq = q.trim().toLowerCase();

    return (items || [])
      .map((it) => {
        const vrsta = it.vrsta || TYPES.OSTALO;
        const cat = it.kategorija || groupForType(vrsta);
        return { ...it, vrsta, kategorija: cat, _status: statusForValidTo(it.vrijediDoYMD) };
      })
      .filter((it) => {
        if (fVrstaFilter !== "Sve" && it.vrsta !== fVrstaFilter) return false;

        if (fStatus !== "Svi") {
          if (fStatus === "Istekli" && it._status.key !== "expired") return false;
          if (fStatus === "Ističe uskoro" && it._status.key !== "soon") return false;
          if (fStatus === "OK" && it._status.key !== "ok") return false;
          if (fStatus === "Bez datuma" && it._status.key !== "none") return false;
        }

        if (!qq) return true;
        const blob = `${it.naziv || ""} ${it.vrsta || ""} ${it.proizvodac || ""} ${it.serijskiBroj || ""} ${
          it.godinaProizvodnje || ""
        } ${it.aparatTip || ""} ${it.aparatKg || ""} ${it.bocaTip || ""} ${it.bocaVolumenL || ""}`.toLowerCase();
        return blob.includes(qq);
      })
      .sort((a, b) => {
        // primarno kategorija redoslijed
        const ga = GROUP_ORDER.indexOf(a.kategorija);
        const gb = GROUP_ORDER.indexOf(b.kategorija);
        if (ga !== gb) return (ga === -1 ? 99 : ga) - (gb === -1 ? 99 : gb);

        // sekundarno status (expired -> soon -> ok -> none)
        const prio = { expired: 0, soon: 1, ok: 2, none: 3 };
        const pa = prio[a._status.key] ?? 9;
        const pb = prio[b._status.key] ?? 9;
        if (pa !== pb) return pa - pb;

        // treće: vrijedi do
        const da = fromYMD(a.vrijediDoYMD) || new Date(3000, 0, 1);
        const db = fromYMD(b.vrijediDoYMD) || new Date(3000, 0, 1);
        if (da - db !== 0) return da - db;

        // četvrto: naziv
        return String(a.naziv || "").localeCompare(String(b.naziv || ""), "hr");
      });
  }, [items, q, fStatus, fVrstaFilter]);

  const grouped = useMemo(() => {
    const map = {};
    GROUP_ORDER.forEach((g) => (map[g] = []));
    filtered.forEach((it) => {
      const g = it.kategorija || groupForType(it.vrsta || TYPES.OSTALO);
      if (!map[g]) map[g] = [];
      map[g].push(it);
    });
    return map;
  }, [filtered]);

  const stats = useMemo(() => {
    const s = { total: 0, expired: 0, soon: 0, ok: 0, none: 0 };
    (items || []).forEach((it) => {
      s.total += 1;
      const st = statusForValidTo(it.vrijediDoYMD);
      s[st.key] = (s[st.key] || 0) + 1;
    });
    return s;
  }, [items]);

  if (!orgId) {
    return (
      <div style={{ padding: 20 }}>
        <h2>Pregled opreme – atesti</h2>
        <div className="info">Nema odabranog DVD-a (orgId). Otvori aplikaciju kroz /app/:orgId/…</div>
      </div>
    );
  }

  return (
    <div style={{ padding: 20 }}>
      <h2>Pregled opreme – atesti</h2>
      <div style={{ color: "#666", marginBottom: 12 }}>
        DVD: <b>{orgName || orgId}</b>
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 14 }}>
        <button
          onClick={openAdd}
          style={{
            background: "#000",
            color: "#fff",
            padding: "10px 14px",
            borderRadius: 8,
            border: "1px solid #000",
            cursor: "pointer",
            fontWeight: 700,
          }}
        >
          + Dodaj opremu/atest
        </button>

        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Pretraži (naziv, proizvođač, serijski...)"
          style={{ ...input, minWidth: 320 }}
        />

        <select value={fVrstaFilter} onChange={(e) => setFVrstaFilter(e.target.value)} style={input}>
          <option value="Sve">Sve vrste</option>
          {ALL_TYPES.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>

        <select value={fStatus} onChange={(e) => setFStatus(e.target.value)} style={input}>
          <option>Svi</option>
          <option>Istekli</option>
          <option>Ističe uskoro</option>
          <option>OK</option>
          <option>Bez datuma</option>
        </select>

        <div style={{ marginLeft: "auto", color: "#444", fontSize: 14 }}>
          Ukupno: <b>{stats.total}</b> • Istekli: <b>{stats.expired}</b> • Uskoro: <b>{stats.soon}</b> • OK:{" "}
          <b>{stats.ok}</b> • Bez datuma: <b>{stats.none}</b>
        </div>
      </div>

      {GROUP_ORDER.map((gname) => {
        const list = grouped[gname] || [];
        if (!list.length) return null;

        return (
          <div key={gname} style={{ marginBottom: 22 }}>
            <h3 style={{ margin: "12px 0" }}>{gname}</h3>

            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 1020, background: "#fff" }}>
                <thead>
                  <tr style={{ background: "#eee" }}>
                    <th style={th}>Status</th>
                    <th style={th}>Vrsta</th>
                    <th style={th}>Naziv</th>
                    <th style={th}>Proizvođač</th>
                    <th style={th}>Godina</th>
                    <th style={th}>Serijski br.</th>
                    <th style={th}>Atest napravljen</th>
                    <th style={th}>Vrijedi do</th>
                    <th style={thRight}>Akcije</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((it) => (
                    <tr key={it.id}>
                      <td style={td}>
                        <span style={badge(it._status.tone)}>{it._status.label}</span>
                      </td>
                      <td style={td}>{it.vrsta || "—"}</td>
                      <td style={td}>
                        <b>{it.naziv || "—"}</b>
                        {it.vrsta === TYPES.APARAT && (it.aparatTip || it.aparatKg) ? (
                          <div style={{ color: "#666", fontSize: 12, marginTop: 2 }}>
                            Tip: <b>{it.aparatTip || "—"}</b> • Kilaža: <b>{it.aparatKg || "—"}</b>
                          </div>
                        ) : null}
                        {it.vrsta === TYPES.IA_BOCA && (it.bocaTip || it.bocaVolumenL) ? (
                          <div style={{ color: "#666", fontSize: 12, marginTop: 2 }}>
                            Boca: <b>{it.bocaTip === "celicna" ? "čelična" : it.bocaTip}</b> • Volumen:{" "}
                            <b>{it.bocaVolumenL || "—"} L</b>
                          </div>
                        ) : null}
                      </td>
                      <td style={td}>{it.proizvodac || "—"}</td>
                      <td style={td}>{it.godinaProizvodnje || "—"}</td>
                      <td style={td}>{it.serijskiBroj || "—"}</td>
                      <td style={td}>{it.atestDatumYMD || "—"}</td>
                      <td style={td}>{it.vrijediDoYMD || "—"}</td>
                      <td style={tdRight}>
                        <button className="btn-secondary" onClick={() => openEdit(it)} style={{ marginRight: 6 }}>
                          Uredi
                        </button>
                        <button className="btn-danger" onClick={() => remove(it.id)}>
                          Obriši
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })}

      <Modal
        open={openModal}
        onClose={() => {
          setOpenModal(false);
          setEditItem(null);
        }}
        title={editItem ? "Uredi opremu/atest" : "Dodaj opremu/atest"}
        maxWidth={920}
      >
        <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
          <div style={field}>
            <label style={label}>Vrsta</label>
            <select
              value={fVrsta}
              onChange={(e) => {
                const v = e.target.value;
                setFVrsta(v);
                // mali UX: reset spec polja kad se mijenja vrsta
                if (v !== TYPES.APARAT) {
                  setFAparatTip("S");
                  setFAparatKg("");
                }
                if (v !== TYPES.IA_BOCA) {
                  setFBocaTip("kompozitna");
                  setFBocaVol("");
                }
              }}
              style={input}
            >
              {ALL_TYPES.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          <div style={field}>
            <label style={label}>Naziv (po želji)</label>
            <input value={fNaziv} onChange={(e) => setFNaziv(e.target.value)} style={input} placeholder="npr. Dräger set 1" />
          </div>

          {/* VATROGASNI APARAT */}
          {fVrsta === TYPES.APARAT ? (
            <>
              <div style={field}>
                <label style={label}>Tip aparata</label>
                <select value={fAparatTip} onChange={(e) => setFAparatTip(e.target.value)} style={input}>
                  <option value="S">S</option>
                  <option value="P">P</option>
                  <option value="CO2">CO2</option>
                </select>
              </div>
              <div style={field}>
                <label style={label}>Kilaža (kg)</label>
                <input
                  value={fAparatKg}
                  onChange={(e) => setFAparatKg(e.target.value)}
                  style={input}
                  placeholder="npr. 9 ili 5"
                />
                <div style={{ fontSize: 12, color: "#666" }}>
                  Oznaka će biti: <b>{fAparatTip}-{fmtDec(fAparatKg) || "?"}</b>
                </div>
              </div>
            </>
          ) : null}

          {/* BOCA ZA IA */}
          {fVrsta === TYPES.IA_BOCA ? (
            <>
              <div style={field}>
                <label style={label}>Tip boce</label>
                <select value={fBocaTip} onChange={(e) => setFBocaTip(e.target.value)} style={input}>
                  <option value="celicna">čelična</option>
                  <option value="kompozitna">kompozitna</option>
                </select>
              </div>
              <div style={field}>
                <label style={label}>Volumen (L)</label>
                <input
                  value={fBocaVol}
                  onChange={(e) => setFBocaVol(e.target.value)}
                  style={input}
                  placeholder="npr. 6.8"
                />
                <div style={{ fontSize: 12, color: "#666" }}>
                  Prikaz: <b>{fmtDec(fBocaVol) || "?"}L</b>
                </div>
              </div>
            </>
          ) : null}

          <div style={field}>
            <label style={label}>Proizvođač</label>
            <input value={fProizvodac} onChange={(e) => setFProizvodac(e.target.value)} style={input} />
          </div>

          <div style={field}>
            <label style={label}>Godina proizvodnje</label>
            <input value={fGodina} onChange={(e) => setFGodina(e.target.value)} placeholder="npr. 2019" style={input} />
          </div>

          <div style={field}>
            <label style={label}>Serijski broj</label>
            <input value={fSerijski} onChange={(e) => setFSerijski(e.target.value)} style={input} />
          </div>

          <div style={field}>
            <label style={label}>Atest napravljen</label>
            <DatePicker selected={fAtestDatum} onChange={(d) => setFAtestDatum(d)} dateFormat="dd.MM.yyyy." locale="hr" />
          </div>

          <div style={field}>
            <label style={label}>Vrijedi do</label>
            <DatePicker
              selected={fVrijediDo}
              onChange={(d) => setFVrijediDo(d)}
              dateFormat="dd.MM.yyyy."
              locale="hr"
              isClearable
              placeholderText="Odaberi datum"
            />
          </div>

          <div style={{ ...field, gridColumn: "1 / -1" }}>
            <label style={label}>Pregled naziva koji će se spremiti</label>
            <div
              style={{
                padding: "10px 12px",
                border: "1px solid #ddd",
                borderRadius: 10,
                background: "#fafafa",
                fontWeight: 700,
              }}
            >
              {computedLabel()}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 14 }}>
          <button
            className="btn-secondary"
            onClick={() => {
              setOpenModal(false);
              setEditItem(null);
            }}
          >
            Odustani
          </button>
          <button onClick={save}>Spremi</button>
        </div>
      </Modal>
    </div>
  );
}

/* ===== UI sitnice ===== */
const th = {
  textAlign: "left",
  padding: "10px 12px",
  fontWeight: 700,
  borderBottom: "1px solid #e4e7eb",
};
const thRight = { ...th, textAlign: "right" };
const td = {
  padding: "10px 12px",
  borderBottom: "1px solid #f0f0f0",
  verticalAlign: "top",
  fontSize: 14,
};
const tdRight = { ...td, textAlign: "right" };

const field = { display: "grid", gap: 6 };
const label = { fontSize: 13, color: "#333" };
const input = {
  padding: "10px 12px",
  border: "1px solid #ccc",
  background: "#fff",
  color: "#000",
  borderRadius: 10,
  outline: "none",
};

function badge(tone) {
  const base = {
    display: "inline-block",
    padding: "4px 8px",
    borderRadius: 999,
    fontSize: 12,
    fontWeight: 800,
    border: "1px solid #ddd",
  };
  if (tone === "danger") return { ...base, background: "#ffe7e7", borderColor: "#ffb3b3" };
  if (tone === "warn") return { ...base, background: "#fff3d6", borderColor: "#ffd08a" };
  if (tone === "ok") return { ...base, background: "#e9ffe9", borderColor: "#a7f0a7" };
  return { ...base, background: "#f2f2f2" };
}