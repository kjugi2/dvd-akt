import { Outlet, NavLink, useParams } from "react-router-dom";
import { signOut } from "firebase/auth";
import { auth } from "../lib/firebase"; // <-- ako ti je putanja drugačija, promijeni
// Ako auth exportaš drugdje, samo prilagodi import.

export default function OrgAppLayout() {
  const { orgId } = useParams();

  // Ovo kasnije vežeš na session (role). Za sad stavljam true/false placeholder.
  // U Koraku 2B ćemo spojiti na userIndex role.
  const isAdmin = true;

  const navItems = [
    { to: "", label: "Početna", end: true },
    { to: "dogadaji", label: "Događaji" },
    { to: "dogadaji-oprema", label: "Događaji Oprema" },
    { to: "dogadaji-aktivnosti", label: "Popis aktivnosti" },

    { to: "oprema", label: "Oprema" },
    { to: "oprema-cijevi", label: "Oprema (cijevi)" },
    { to: "inventura", label: "Inventura" },

    { to: "vozila", label: "Vozila" },

    { to: "kontrolna-knjiga", label: "Kontrolna knjiga" },
    { to: "knjiga-zaduzenja", label: "Knjiga zaduženja" },
    { to: "masovno-zaduzenje", label: "Masovno zaduženje" },

    { to: "izvjestaji-sjednica", label: "Izvještaji sjednica" },
    { to: "statistika", label: "Statistika" },

    // admin-only primjer:
    { to: "clanovi", label: "Članovi", adminOnly: true },
  ];

  return (
    <div style={{ display: "flex", minHeight: "100vh" }}>
      {/* SIDEBAR */}
      <aside
        style={{
          width: 260,
          background: "#111827",
          color: "white",
          padding: 16,
          display: "flex",
          flexDirection: "column",
          gap: 12,
        }}
      >
        <div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>🔥 FireTrack</div>
          <div style={{ fontSize: 12, opacity: 0.8, marginTop: 4 }}>
            DVD: {orgId}
          </div>
        </div>

        <nav style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {navItems
            .filter((x) => !x.adminOnly || isAdmin)
            .map((item) => (
              <NavLink
                key={item.to || "index"}
                to={`/app/${orgId}/${item.to}`}
                end={item.end}
                style={({ isActive }) => ({
                  padding: "8px 10px",
                  borderRadius: 8,
                  textDecoration: "none",
                  color: "white",
                  background: isActive ? "#1f2937" : "transparent",
                  fontWeight: isActive ? 700 : 400,
                })}
              >
                {item.label}
              </NavLink>
            ))}
        </nav>

        <div style={{ marginTop: "auto" }}>
          <button
            onClick={() => signOut(auth)}
            style={{
              width: "100%",
              background: "#ef4444",
              color: "white",
              border: "none",
              padding: "10px 12px",
              borderRadius: 10,
              cursor: "pointer",
              fontWeight: 700,
            }}
          >
            Odjava
          </button>
        </div>
      </aside>

      {/* CONTENT */}
      <main style={{ flex: 1, padding: 24 }}>
        <Outlet />
      </main>
    </div>
  );
}