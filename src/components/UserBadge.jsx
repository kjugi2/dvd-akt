// src/components/UserBadge.jsx
import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useActiveOrg } from "../hooks/useActiveOrg";
import LogoutButton from "./LogoutButton";

export default function UserBadge({showOrganization=true}) {
  const { loading, role, orgId, fullName, user } = useActiveOrg();
  const [orgName, setOrgName] = useState(null);

  useEffect(() => {
    let alive = true;

    async function loadOrgName() {
      if (!orgId) {
        setOrgName(null);
        return;
      }
      try {
        const snap = await getDoc(doc(db, "orgs", orgId));
        if (!alive) return;
        setOrgName(snap.exists() ? snap.data()?.name : orgId);
      } catch (e) {
        console.error("[UserBadge] load org name failed:", e);
        if (alive) setOrgName(orgId);
      }
    }

    loadOrgName();
    return () => {
      alive = false;
    };
  }, [orgId]);

  if (loading || !user) return null;

  const dvdLabel =
    role === "superadmin"
      ? "Superadmin"
      : orgName
      ? `DVD: ${orgName}`
      : "DVD: …";

  const nameLabel = fullName || user.email;

  const dotStyle = {
    width: 10,
    height: 10,
    borderRadius: 999,
    background:
      role === "superadmin"
        ? "linear-gradient(180deg, #f97316, #ef4444)"
        : "linear-gradient(180deg, #22c55e, #16a34a)",
    boxShadow:
      role === "superadmin"
        ? "0 0 0 3px rgba(239,68,68,0.18)"
        : "0 0 0 3px rgba(34,197,94,0.16)",
    flex: "0 0 auto",
  };

  const chipStyle = {
    display: "inline-flex",
    alignItems: "center",
    gap: 6,
    padding: "4px 8px",
    borderRadius: 999,
    background: "rgba(255,255,255,0.06)",
    border: "1px solid rgba(255,255,255,0.10)",
    color: "var(--ft-text, #fff)",
    fontSize: 11,
    lineHeight: 1,
    whiteSpace: "nowrap",
  };

  const roleChipStyle = {
    padding: "3px 8px",
    borderRadius: 999,
    background:
      role === "superadmin"
        ? "rgba(239,68,68,0.18)"
        : "rgba(59,130,246,0.16)",
    border:
      role === "superadmin"
        ? "1px solid rgba(239,68,68,0.25)"
        : "1px solid rgba(59,130,246,0.22)",
    color: "var(--ft-text, #fff)",
    fontSize: 11,
    fontWeight: 800,
    letterSpacing: 0.2,
    whiteSpace: "nowrap",
  };

  return (
    <div className="ft-user-badge"
      style={{
        display: "flex",
        alignItems: "center",
        gap: 10,
        color: "var(--ft-text, #fff)",
        minWidth: 0,
      }}
    >
      <span className="ft-user-dot" style={dotStyle} aria-hidden="true" />

      <div className="ft-user-info" style={{ display: "grid", gap: 4, minWidth: 0 }}>
        <div className="ft-user-name"
          style={{
            fontWeight: 900,
            fontSize: 13,
            lineHeight: 1.1,
            maxWidth: 260,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            letterSpacing: 0.2,
          }}
          title={nameLabel}
        >
          {nameLabel}
        </div>

        <div className="ft-user-chips" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {showOrganization&&<span className="ft-user-dvd" style={chipStyle} title={dvdLabel}>{dvdLabel}</span>}
          <span className="ft-user-role" style={roleChipStyle}>{role}</span>
        </div>
      </div>

      <div className="ft-user-logout" style={{ marginLeft: 6 }}>
        <LogoutButton />
      </div>
    </div>
  );
}