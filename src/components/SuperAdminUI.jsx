import FireTrackIcon from "./FireTrackIcon";

export function AdminStats({ counts, kind = "org", ready = true }) {
  const users = kind === "user";
  const entries = [
    ["total", users ? "Ukupno korisnika" : "Ukupno društava", users ? "users" : "building", ""],
    ["active", users ? "Aktivni korisnici" : "Aktivna društva", "checkbook", "sa-green"],
    ["inactive", users ? "Neaktivni korisnici" : "Neaktivna društva", "shield", "sa-red"],
  ];
  return <section className="sa-stats" aria-label="Sažetak">
    {entries.map(([key,label,icon,tone]) => <div className="sa-stat" key={key}>
      <div className="sa-stat-content"><span>{label}</span><strong>{ready ? counts[key] : "—"}</strong></div>
      <span className={"sa-stat-icon "+tone}><FireTrackIcon name={icon} size={22}/></span>
    </div>)}
  </section>;
}

export function AdminStatus({ active, user = false }) {
  return <span className={"sa-status "+(active ? "sa-green" : "sa-red")}>
    <i aria-hidden="true"/>{active ? (user ? "Aktivan" : "Aktivno") : (user ? "Neaktivan" : "Neaktivno")}
  </span>;
}

export function AdminFilters({ search, setSearch, status, setStatus, user = false }) {
  return <div className="sa-filters">
    <label className="sa-field"><span>Pretraga</span><input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder={user ? "Ime, prezime ili e-mail" : "Naziv društva"} /></label>
    <label className="sa-field"><span>Status</span><select value={status} onChange={e=>setStatus(e.target.value)}>
      <option value="all">{user ? "Svi korisnici" : "Sva društva"}</option>
      <option value="active">{user ? "Aktivni" : "Aktivna"}</option>
      <option value="inactive">{user ? "Neaktivni" : "Neaktivna"}</option>
    </select></label>
  </div>;
}

export function AdminNotice({ children, error = false }) {
  return <div className={"sa-notice "+(error ? "sa-red" : "sa-green")} role={error ? "alert" : "status"}>{children}</div>;
}

export function AdminIdentity({ name, detail, icon = "building" }) {
  return <div className="sa-identity">
    <span className="sa-identity-icon"><FireTrackIcon name={icon} size={20}/></span>
    <div><strong>{name}</strong>{detail && <small>{detail}</small>}</div>
  </div>;
}
