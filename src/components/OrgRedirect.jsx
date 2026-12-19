// src/components/OrgRedirect.jsx
import { Navigate } from "react-router-dom";
import { useActiveOrg } from "../hooks/useActiveOrg";

export default function OrgRedirect({ to = "/" }) {
  const { loading, role, orgId, active, error } = useActiveOrg();

  if (loading) return null;

  if (role === "superadmin") return <Navigate to="/superadmin" replace />;

  if (error || !orgId || active !== true) {
    return (
      <div style={{ padding: 16 }}>
        <h2>Nemaš pristup</h2>
        <p>{error || "Nisi dodan u sustav ili ti je pristup ugašen."}</p>
      </div>
    );
  }

  return <Navigate to={`/app/${orgId}${to}`} replace />;
}