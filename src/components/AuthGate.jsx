import {SUPERADMIN_UID} from "../constants/superAdmin.js";
// src/components/AuthGate.jsx
import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../lib/firebase";
import LegalGate from "./LegalGate";
import { LEGAL_ACCEPTANCE_REQUIRED } from "../legal/documents";

export default function AuthGate({ children }) {
  const loc = useLocation();
  const [user, setUser] = useState(undefined); // undefined = čekamo

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u); // u je user ili null (na logout)
    });

    return () => unsub();
  }, []);

  if (user === undefined) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        Učitavanje...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/prijava" replace state={{ from: loc.pathname + loc.search }} />;
  }

  if (user.uid !== SUPERADMIN_UID && !user.emailVerified) {
    return <Navigate to="/prijava" replace state={{ message: "Potvrdi svoju e-mail adresu. Prijavi se za slanje poveznice za potvrdu." }} />;
  }

  if (!LEGAL_ACCEPTANCE_REQUIRED) return children;
  return <LegalGate key={user.uid} user={user}>{children}</LegalGate>;
}