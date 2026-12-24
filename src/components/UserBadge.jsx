import { Link } from "react-router-dom";
import { useActiveOrg } from "../hooks/useActiveOrg";
import useProfilePhoto from "../hooks/useProfilePhoto";
import LogoutButton from "./LogoutButton";

const roleNames = { admin: "Administrator", member: "Član", superadmin: "Superadministrator" };

export default function UserBadge({ showOrganization = true }) {
  const session=useActiveOrg();
  const { loading, role, orgName, user, fullName,isSuperAdmin } = session;
  const photo=useProfilePhoto(session).data?.photo;
  if (loading || !user) return null;

  const name = fullName?.trim() || user.displayName?.trim() || user.email || "Korisnik";
  const parts = name.split(/\s+/);
  const initials = (parts.length > 1
    ? parts[0][0] + parts[parts.length - 1][0]
    : Array.from(name).slice(0, 2).join("")).toLocaleUpperCase("hr-HR");
  const roleLabel = isSuperAdmin?roleNames.superadmin:roleNames[role] || "Korisnik";

  return (
    <div className="ft-user-badge">
      <Link to="/moj-profil" className="ft-user-profile ft-profile-link" title="Moj profil" aria-label="Moj profil">
        <span className="ft-user-avatar" aria-hidden="true">{photo?<img src={photo} alt=""/>:initials}</span>
        <div className="ft-user-info">
          <span className="ft-user-name">{name}</span>
          <span className="ft-user-role">{roleLabel}{showOrganization && orgName ? " · " + orgName : ""}</span>
        </div>
      </Link>
      <div className="ft-user-logout"><LogoutButton /></div>
    </div>
  );
}
