// src/components/Sidebar.jsx
import { NavLink } from "react-router-dom";
import logo from "/logo.png";
import { useActiveOrg } from "../hooks/useActiveOrg";

export default function Sidebar() {
  const { loading, orgId, role } = useActiveOrg();

  const linkClass = ({ isActive }) => `navlink${isActive ? " active" : ""}`;

  const base = orgId ? `/app/${orgId}` : "";
  const toOrg = (path) => `${base}${path}`;

  const disabled = loading;

  const Nav = ({ to, children, end = false }) => (
    <NavLink
      to={to}
      end={end}
      className={linkClass}
      onClick={(e) => {
        if (disabled) e.preventDefault();
      }}
      style={disabled ? { opacity: 0.5, pointerEvents: "none" } : undefined}
    >
      {children}
    </NavLink>
  );

  // SUPERADMIN VIEW
  if (role === "superadmin") {
    return (
      <aside className="sidebar">
        <img src={logo} alt="Logo" />
        <h2>FireTrack</h2>
        <nav>
          <Nav to="/superadmin" end>
            Superadmin
          </Nav>
        </nav>
      </aside>
    );
  }

  return (
    <aside className="sidebar">
      <img src={logo} alt="Logo" />
      <h2>FireTrack</h2>

      <nav>
        <Nav to={toOrg("/")} end>
          Početna
        </Nav>

        <Nav to={toOrg("/dogadaji")}>Događaji</Nav>

        <Nav to={toOrg("/dogadaji-oprema")}>Događaji – oprema</Nav>

        <Nav to={toOrg("/dogadaji-aktivnosti")}>
          Događaji – popis aktivnosti
        </Nav>

        <Nav to={toOrg("/statistika")}>Statistika</Nav>

        <Nav to={toOrg("/clanovi")}>Članovi</Nav>

        <Nav to={toOrg("/vozila")}>Vozila</Nav>

        <Nav to={toOrg("/knjiga-zaduzenja")}>Knjiga zaduženja</Nav>

        <Nav to={toOrg("/kontrolna-knjiga")}>
          Kontrolna knjiga opreme
        </Nav>

        <Nav to={toOrg("/inventura")}>Inventura</Nav>

        {/* 🔥 NOVA STRANICA */}
        <Nav to={toOrg("/atesti")}>Pregled opreme – atesti</Nav>

        <Nav to={toOrg("/izvjestaji-sjednica")}>
          Izvještaji sjednica
        </Nav>
      </nav>
    </aside>
  );
}