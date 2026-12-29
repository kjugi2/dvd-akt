// src/components/OrgGate.jsx
import { Link,Navigate, useParams } from "react-router-dom";
import { useActiveOrg } from "../hooks/useActiveOrg";

export default function OrgGate({ children }) {
  const { orgId: routeOrgId } = useParams();
  const { loading, role, orgId, active, error,isSuperAdmin,needsChoice } = useActiveOrg();

  if (loading) return null;
  if (needsChoice) return <Navigate to="/odabir-drustva" replace/>;

  if (role === "superadmin" && !isSuperAdmin) return <Navigate to="/superadmin" replace />;

  if (error || !orgId || active !== true) {
    return (
      <div style={{ padding: 16 }}>
        <h2>Nemaš pristup</h2>
        <p>{error || "Nisi dodan u sustav ili ti je pristup ugašen."}</p>
        {isSuperAdmin?<Link to="/superadmin">Povratak u SuperAdmin panel</Link>:<p>Javi se adminu.</p>}
      </div>
    );
  }

  // Ako netko upiše krivi orgId u URL, prebaci ga na njegov pravi
  if (routeOrgId && routeOrgId !== orgId) {
    return <Navigate to={`/app/${orgId}`} replace />;
  }

  return children;
}