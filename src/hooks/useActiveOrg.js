// src/hooks/useActiveOrg.js
import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../lib/firebase";

function emailKey(email) {
  return (email || "").trim().toLowerCase();
}

export function useActiveOrg() {
  const [state, setState] = useState({
    loading: true,
    user: null,
    orgId: null,
    role: null,
    active: null,
    fullName: null,
    error: null,
  });

  useEffect(() => {
    let alive = true;

    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!alive) return;

      if (!u) {
        setState({
          loading: false,
          user: null,
          orgId: null,
          role: null,
          active: null,
          fullName: null,
          error: null,
        });
        return;
      }

      const superUid = import.meta.env.VITE_SUPERADMIN_UID;
      if (superUid && u.uid === superUid) {
        setState({
          loading: false,
          user: u,
          orgId: null,
          role: "superadmin",
          active: true,
          fullName: u.displayName || null,
          error: null,
        });
        return;
      }

      try {
        const em = emailKey(u.email);
        if (!em) {
          setState({
            loading: false,
            user: u,
            orgId: null,
            role: null,
            active: null,
            fullName: null,
            error: "Korisnik nema email (nije podržano za ovaj login).",
          });
          return;
        }

        const snap = await getDoc(doc(db, "userIndex", em));
        if (!snap.exists()) {
          setState({
            loading: false,
            user: u,
            orgId: null,
            role: null,
            active: null,
            fullName: null,
            error: "Nemaš pristup (nisi dodan u sustav).",
          });
          return;
        }

        const data = snap.data() || {};
        setState({
          loading: false,
          user: u,
          orgId: data.orgId ?? null,
          role: data.role ?? null,
          active: data.active ?? null,
          fullName: data.fullName ?? null,
          error: null,
        });
      } catch (e) {
        console.error("[useActiveOrg] failed:", e);
        setState((prev) => ({
          ...prev,
          loading: false,
          user: u,
          error: e?.message || "Greška pri učitavanju userIndex.",
        }));
      }
    });

    return () => {
      alive = false;
      unsub();
    };
  }, []);

  return state;
}

export default useActiveOrg;