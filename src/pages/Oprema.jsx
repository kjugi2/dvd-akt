// src/pages/Oprema.jsx
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toSlug } from "../utils/slug";
import { OPREMA_KATEGORIJE } from "../constants/opremaKategorije";
import Modal from "../components/Modal";

import { OpremaAPI } from "../services/db";
import useActiveOrg from "../hooks/useActiveOrg";

const CIJEV_TIP_OPCIJE = ["Tlačna", "Usisna"];
const CIJEV_PROMJER_OPCIJE = ["A", "B", "C", "D"];

export default function Oprema() {
  const { kat } = useParams();
  const { orgId } = useActiveOrg();

  const [oprema, setOprema] = useState([]);
  const [lastError, setLastError] = useState("");

  const [naziv, setNaziv] = useState("");
  const [inv, setInv] = useState("");
  const [editId, setEditId] = useState(null);
  const [q, setQ] = useState("");

  const [openModal, setOpenModal] = useState(false);
  const [cTip, setCTip] = useState("Tlačna");
  const [cPromjer, setCPromjer] = useState("C");

  const selectedCategory =
    kat ? OPREMA_KATEGORIJE.find((k) => toSlug(k) === kat) : null;

  const isCijevi = selectedCategory === "Vatrogasne cijevi";

  // realtime subscribe (org-aware)
  useEffect(() => {
    if (!orgId) return;
    let unsub;

    (async () => {
      try {
        unsub = await OpremaAPI.subscribe(setOprema, [["orgId", "==", orgId]]);
      } catch (err) {
        console.error("Greška pri subscribe-u na opremu:", err);
        setLastError(err?.message || String(err));
      }
    })();

    return () => unsub && unsub();
  }, [orgId]);

  // ESC za zatvaranje modala / reset forme
  useEffect(() => {
    const onEsc = (e) => {
      if (e.key === "Escape") {
        if (openModal) setOpenModal(false);
        resetForm();
      }
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openModal]);

  const resetForm = () => {
    setNaziv("");
    setInv("");
    setEditId(null);
    setCTip("Tlačna");
    setCPromjer("C");
    setLastError("");
  };

  const dodaj = async () => {
    if (!orgId) {
      alert("Nema odabranog DVD-a (orgId).");
      return;
    }
    if (!selectedCategory) return; // ne dodajemo bez kategorije route-a
    if (!naziv.trim()) return;

    const base = {
      orgId,
      naziv: naziv.trim(),
      kategorija: selectedCategory,
      inv: inv.trim() || "",
    };

    const payload = isCijevi ? { ...base, tip: cTip, promjer: cPromjer } : base;

    try {
      await OpremaAPI.create(payload);
      resetForm();
    } catch (err) {
      console.error("Greška dodavanja opreme:", err);
      setLastError(err?.message || String(err));
    }
  };

  const spremi = async () => {
    if (!orgId) {
      alert("Nema odabranog DVD-a (orgId).");
      return;
    }
    if (!editId) return;
    if (!selectedCategory) return;
    if (!naziv.trim()) return;

    const base = {
      // orgId ostaje isti
      orgId,
      naziv: naziv.trim(),
      kategorija: selectedCategory,
      inv: inv.trim() || "",
    };

    const payload = isCijevi ? { ...base, tip: cTip, promjer: cPromjer } : base;

    try {
      await OpremaAPI.update(editId, payload);
      resetForm();
      setOpenModal(false);
    } catch (err) {
      console.error("Greška spremanja opreme:", err);
      setLastError(err?.message || String(err));
    }
  };

  const uredi = (id) => {
    const o = oprema.find((x) => x.id === id);
    if (!o) return;

    setEditId(id);
    setNaziv(o.naziv || "");
    setInv(o.inv || "");

    // cijevi: povuci i tip/promjer te otvori modal
    if (o.kategorija === "Vatrogasne cijevi") {
      setCTip(o.tip || "Tlačna");
      setCPromjer(o.promjer || "C");
      setOpenModal(true);
    } else {
      // za druge kategorije nema posebnog modala
      setOpenModal(false);
    }
  };

  const obrisi = async (id) => {
    if (!window.confirm("Sigurno obrisati opremu?")) return;
    try {
      await OpremaAPI.remove(id);
      if (editId === id) resetForm();
    } catch (err) {
      console.error("Greška brisanja opreme:", err);
      setLastError(err?.message || String(err));
    }
  };

  const listForView = useMemo(() => {
    if (!selectedCategory) return oprema;
    return oprema.filter((o) => o.kategorija === selectedCategory);
  }, [oprema, selectedCategory]);

  const filtered = useMemo(() => {
    const ql = q.trim().toLowerCase();
    if (!ql) return listForView;

    return listForView.filter((o) => {
      return (
        (o.naziv || "").toLowerCase().includes(ql) ||
        (o.kategorija || "").toLowerCase().includes(ql) ||
        String(o.inv || "").toLowerCase().includes(ql) ||
        String(o.tip || "").toLowerCase().includes(ql) ||
        String(o.promjer || "").toLowerCase().includes(ql)
      );
    });
  }, [listForView, q]);

  // Root: kategorije
  if (!kat) {
    return (
      <div style={{ padding: 24 }}>
        <h2>Oprema</h2>
        <p>Odaberi kategoriju:</p>

        {/* brzi shortcut */}
        <div style={{ marginBottom: 10 }}>
          <Link className="cat-btn" to="/oprema/cijevi">Vatrogasne cijevi</Link>
        </div>

        <div className="category-grid">
          {OPREMA_KATEGORIJE.map((k) => (
            <Link key={k} className="cat-btn" to={`/oprema/${toSlug(k)}`}>
              {k}
            </Link>
          ))}
        </div>
      </div>
    );
  }

  // Nepoznata kategorija
  if (kat && !selectedCategory) {
    return (
      <div style={{ padding: 24 }}>
        <h2>Oprema</h2>
        <p>Kategorija ne postoji.</p>
        <div className="breadcrumbs">
          <Link to="/oprema">← Sve kategorije</Link>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: 24 }}>
      <h2>Oprema — {selectedCategory}</h2>
      <div className="breadcrumbs">
        <Link to="/oprema">← Sve kategorije</Link>
      </div>

      {lastError && (
        <div
          style={{
            background: "#ffe6e6",
            border: "1px solid #ffb3b3",
            color: "#900",
            padding: "8px 12px",
            borderRadius: 6,
            margin: "10px 0 12px",
          }}
        >
          <b>Greška:</b> {lastError}
        </div>
      )}

      {/* Forma dodavanja */}
      {isCijevi ? (
        <div style={{ margin: "8px 0 16px" }}>
          <button
            onClick={() => {
              resetForm();
              setOpenModal(true);
            }}
          >
            Dodaj
          </button>
        </div>
      ) : (
        <div className="form-row">
          <input
            type="text"
            placeholder="Naziv opreme (obavezno)"
            value={naziv}
            onChange={(e) => setNaziv(e.target.value)}
          />

          <input
            type="text"
            placeholder="Inventarski broj (opcionalno)"
            value={inv}
            onChange={(e) => setInv(e.target.value)}
          />

          {editId === null ? (
            <button onClick={dodaj} disabled={!naziv.trim()}>
              Dodaj
            </button>
          ) : (
            <>
              <button className="btn-secondary" onClick={spremi} disabled={!naziv.trim()}>
                Spremi izmjene
              </button>
              <button
                className="btn-secondary"
                onClick={() => {
                  resetForm();
                }}
              >
                Odustani
              </button>
            </>
          )}
        </div>
      )}

      <div className="list-header">
        <h3>Popis opreme</h3>
        <input
          className="search"
          type="text"
          placeholder="Pretraži…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Naziv</th>
              {isCijevi && <th>Tip</th>}
              {isCijevi && <th>Promjer</th>}
              <th>Inventarski broj</th>
              <th>Akcije</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((o, i) => (
              <tr key={o.id}>
                <td>{i + 1}</td>
                <td>{o.naziv}</td>
                {isCijevi && <td>{o.tip || "—"}</td>}
                {isCijevi && <td>{o.promjer || "—"}</td>}
                <td>{o.inv || "—"}</td>
                <td>
                  <div className="actions">
                    <button className="btn-secondary" onClick={() => uredi(o.id)}>
                      Uredi
                    </button>
                    <button className="btn-danger" onClick={() => obrisi(o.id)}>
                      Obriši
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={isCijevi ? 6 : 5}>Nema rezultata.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Modal za dodavanje/uređivanje cijevi */}
      <Modal open={openModal} onClose={() => { setOpenModal(false); resetForm(); }}>
        <h3>{editId ? "Uredi vatrogasnu cijev" : "Dodaj vatrogasnu cijev"}</h3>

        <div className="form-row" style={{ marginTop: 12 }}>
          <input
            type="text"
            placeholder="Naziv (obavezno) (npr. C52 15 m)"
            value={naziv}
            onChange={(e) => setNaziv(e.target.value)}
            autoFocus
          />

          <select value={cTip} onChange={(e) => setCTip(e.target.value)}>
            {CIJEV_TIP_OPCIJE.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>

          <select value={cPromjer} onChange={(e) => setCPromjer(e.target.value)}>
            {CIJEV_PROMJER_OPCIJE.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>

          <input
            type="text"
            placeholder="Inventarski broj (opcionalno)"
            value={inv}
            onChange={(e) => setInv(e.target.value)}
          />
        </div>

        <div style={{ display: "flex", gap: 8, marginTop: 12, justifyContent: "flex-end" }}>
          <button
            className="btn-secondary"
            onClick={() => {
              setOpenModal(false);
              resetForm();
            }}
          >
            Odustani
          </button>

          <button
            onClick={async () => {
              // samo zaštita
              if (!naziv.trim()) return;

              if (editId) {
                await spremi();
              } else {
                await dodaj();
                setOpenModal(false);
              }
            }}
            disabled={!naziv.trim()}
          >
            {editId ? "Spremi" : "Dodaj"}
          </button>
        </div>
      </Modal>
    </div>
  );
}