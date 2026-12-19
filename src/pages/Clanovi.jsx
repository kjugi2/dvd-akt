// src/pages/Clanovi.jsx
import { useState, useMemo, useEffect } from "react";
import { useParams } from "react-router-dom";
import DatePicker, { registerLocale } from "react-datepicker";
import hr from "date-fns/locale/hr";
import { ClanoviAPI } from "../services/db";

registerLocale("hr", hr);

// utili: konverzija datuma
function toYMD(date) {
  if (!date) return "";
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function fromYMD(ymd) {
  if (!ymd) return null;
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

export default function Clanovi() {
  const { orgId } = useParams();

  const [clanovi, setClanovi] = useState([]);

  const [showForm, setShowForm] = useState(false);
  const [ime, setIme] = useState("");
  const [prezime, setPrezime] = useState("");
  const [uloga, setUloga] = useState("");
  const [telefon, setTelefon] = useState("");
  const [email, setEmail] = useState("");
  const [datumRodenjaDate, setDatumRodenjaDate] = useState(null);
  const [oib, setOib] = useState("");
  const [lijecnickiDate, setLijecnickiDate] = useState(null);
  const [editId, setEditId] = useState(null);

  // ✅ realtime subscribe PO DVD-u
  useEffect(() => {
    if (!orgId) return;

    let unsub;
    (async () => {
      unsub = await ClanoviAPI.subscribe(orgId, setClanovi);
    })();

    const onEsc = (e) => {
      if (e.key === "Escape") {
        resetForm();
        setShowForm(false);
      }
    };

    window.addEventListener("keydown", onEsc);

    return () => {
      unsub && unsub();
      window.removeEventListener("keydown", onEsc);
    };
  }, [orgId]);

  const resetForm = () => {
    setIme("");
    setPrezime("");
    setUloga("");
    setTelefon("");
    setEmail("");
    setDatumRodenjaDate(null);
    setOib("");
    setLijecnickiDate(null);
    setEditId(null);
  };

  // ✅ SAMO ime i prezime su obavezni
  const requiredOk = ime.trim() && prezime.trim();

  const dodajClana = async () => {
    if (!requiredOk) return;

    await ClanoviAPI.create(orgId, {
      ime,
      prezime,
      uloga,
      telefon,
      email,
      datumRodenja: toYMD(datumRodenjaDate),
      oib,
      lijecnicki: toYMD(lijecnickiDate),
    });

    resetForm();
    setShowForm(false);
  };

  const spremiClana = async () => {
    if (!editId || !requiredOk) return;

    await ClanoviAPI.update(orgId, editId, {
      ime,
      prezime,
      uloga,
      telefon,
      email,
      datumRodenja: toYMD(datumRodenjaDate),
      oib,
      lijecnicki: toYMD(lijecnickiDate),
    });

    resetForm();
    setShowForm(false);
  };

  const uredi = (id) => {
    const c = clanovi.find((x) => x.id === id);
    if (!c) return;

    setEditId(id);
    setIme(c.ime || "");
    setPrezime(c.prezime || "");
    setUloga(c.uloga || "");
    setTelefon(c.telefon || "");
    setEmail(c.email || "");
    setDatumRodenjaDate(fromYMD(c.datumRodenja || ""));
    setOib(c.oib || "");
    setLijecnickiDate(fromYMD(c.lijecnicki || ""));
    setShowForm(true);
  };

  const obrisi = async (id) => {
    if (!window.confirm("Sigurno obrisati člana?")) return;
    await ClanoviAPI.remove(orgId, id);
  };

  const filtered = useMemo(() => clanovi, [clanovi]);

  return (
    <div>
      <h2>Članovi</h2>

      {clanovi.length === 0 && (
        <div className="info">
          Nema članova u bazi. Klikni <b>Dodaj člana</b> za unos prvog.
        </div>
      )}

      <button onClick={() => setShowForm(true)}>Dodaj člana</button>

      <div className="table-wrap" style={{ marginTop: "12px" }}>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Ime</th>
              <th>Prezime</th>
              <th>Uloga</th>
              <th>Telefon</th>
              <th>Email</th>
              <th>Datum rođenja</th>
              <th>OIB</th>
              <th>Liječnički</th>
              <th>Akcije</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((c, i) => (
              <tr key={c.id}>
                <td>{i + 1}</td>
                <td>{c.ime}</td>
                <td>{c.prezime}</td>
                <td>{c.uloga || "—"}</td>
                <td>{c.telefon || "—"}</td>
                <td>{c.email || "—"}</td>
                <td>{c.datumRodenja || "—"}</td>
                <td>{c.oib || "—"}</td>
                <td>{c.lijecnicki || "—"}</td>
                <td>
                  <div className="actions">
                    <button className="btn-secondary" onClick={() => uredi(c.id)}>
                      Uredi
                    </button>
                    <button className="btn-danger" onClick={() => obrisi(c.id)}>
                      Obriši
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan="10">Nema unosa.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div
          className="modal-overlay"
          onClick={() => {
            resetForm();
            setShowForm(false);
          }}
        >
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>{editId ? "Uredi člana" : "Dodaj člana"}</h3>

            <div className="modal-body">
              <div className="form-col">
                <label>Ime *</label>
                <input
                  type="text"
                  value={ime}
                  onChange={(e) => setIme(e.target.value)}
                />
              </div>

              <div className="form-col">
                <label>Prezime *</label>
                <input
                  type="text"
                  value={prezime}
                  onChange={(e) => setPrezime(e.target.value)}
                />
              </div>

              <div className="form-col">
                <label>Uloga</label>
                <input
                  type="text"
                  value={uloga}
                  onChange={(e) => setUloga(e.target.value)}
                />
              </div>

              <div className="form-col">
                <label>Telefon</label>
                <input
                  type="text"
                  value={telefon}
                  onChange={(e) => setTelefon(e.target.value)}
                />
              </div>

              <div className="form-col">
                <label>Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="form-row">
                {editId ? (
                  <button onClick={spremiClana} disabled={!requiredOk}>
                    Spremi izmjene
                  </button>
                ) : (
                  <button onClick={dodajClana} disabled={!requiredOk}>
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