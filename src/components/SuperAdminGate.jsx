import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../lib/firebase";

const SUPERADMIN_UID = import.meta.env.VITE_SUPERADMIN_UID;

export default function SuperAdminGate({ children }) {
  const [user, setUser] = useState(undefined); // undefined = loading

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUser(u ?? null));
    return () => unsub();
  }, []);

  if (user === undefined) return null;

  if (!user) return <Navigate to="/prijava" replace />;

  if (!SUPERADMIN_UID || user.uid !== SUPERADMIN_UID) {
    return <Navigate to="/" replace />;
  }

  return children;
}