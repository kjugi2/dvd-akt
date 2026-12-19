// src/services/db.js
import { db, auth } from "../lib/firebase";
import {
  collection,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  serverTimestamp,
  onSnapshot,
  query,
  orderBy,
  where,
  limit,
} from "firebase/firestore";

/** Čeka da Firebase Auth “dođe k sebi” (user ili null) */
function waitForAuth() {
  return new Promise((resolve) => {
    const unsub = auth.onAuthStateChanged((user) => {
      unsub();
      resolve(user);
    });
  });
}

/* ---------- Helper: normalizacija naziva (bez dijakritika, trim, lower, 1 razmak) ---------- */
const normalizeName = (s) =>
  (s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");

/* ---------- Helper: pokušaj izvući orgId iz URL-a ili localStorage ---------- */
function getActiveOrgId() {
  try {
    // 1) URL: /app/:orgId/...
    const p = window.location?.pathname || "";
    const m = p.match(/\/app\/([^/]+)(?:\/|$)/);
    if (m && m[1]) return decodeURIComponent(m[1]);

    // 2) ponekad može biti /superadmin/:orgId (ako koristiš)
    const m2 = p.match(/\/superadmin\/([^/]+)(?:\/|$)/);
    if (m2 && m2[1]) return decodeURIComponent(m2[1]);

    // 3) fallback: localStorage (ako negdje spremaš)
    const ls =
      localStorage.getItem("orgId") ||
      localStorage.getItem("activeOrgId") ||
      localStorage.getItem("selectedOrgId");
    if (ls) return ls;
  } catch {}
  return null;
}

/** Helper: org subkolekcija ref */
function orgCol(orgId, collectionName) {
  if (!orgId)
    throw new Error(`[db] Nedostaje orgId za kolekciju: ${collectionName}`);
  return collection(db, "orgs", orgId, collectionName);
}

/**
 * Normaliziraj argumente tako da podržimo:
 * - subscribe(cb, filters?)
 * - subscribe(orgId, cb, filters?)
 * - create(data) / create(orgId, data)
 * - update(id, data) / update(orgId, id, data)
 * - remove(id) / remove(orgId, id)
 */
function resolveOrgArg(maybeOrgId) {
  const orgId = maybeOrgId || getActiveOrgId();
  if (!orgId)
    throw new Error("[db] Ne mogu odrediti orgId (URL nije /app/:orgId/...)");
  return orgId;
}

/** Generički CRUD za org subkolekciju: orgs/{orgId}/{collectionName} */
function makeOrgCrud(
  collectionName,
  { defaultOrderBy = ["createdAt", "desc"], trimStringFields = true } = {}
) {
  const trimObj = (obj) => {
    if (!trimStringFields || !obj) return obj;
    const out = {};
    for (const [k, v] of Object.entries(obj)) {
      out[k] = typeof v === "string" ? v.trim() : v;
    }
    return out;
  };

  return {
    /** READ (jednokratno) */
    async listOnce(...args) {
      // listOnce(filters?) OR listOnce(orgId, filters?)
      let orgId, filters;
      if (typeof args[0] === "string") {
        orgId = resolveOrgArg(args[0]);
        filters = args[1] || [];
      } else {
        orgId = resolveOrgArg(null);
        filters = args[0] || [];
      }

      await waitForAuth();
      const colRef = orgCol(orgId, collectionName);

      let qy = query(colRef, orderBy(...defaultOrderBy));
      if (filters.length) {
        filters.forEach(([f, op, v]) => (qy = query(qy, where(f, op, v))));
      }

      const snap = await getDocs(qy);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    },

    /** READ (realtime) */
    async subscribe(...args) {
      // subscribe(cb, filters?) OR subscribe(orgId, cb, filters?)
      let orgId, callback, filters;

      if (typeof args[0] === "string") {
        orgId = resolveOrgArg(args[0]);
        callback = args[1];
        filters = args[2] || [];
      } else {
        orgId = resolveOrgArg(null);
        callback = args[0];
        filters = args[1] || [];
      }

      if (typeof callback !== "function") {
        throw new Error(
          `[${collectionName}] subscribe: callback mora biti funkcija`
        );
      }

      await waitForAuth();
      const colRef = orgCol(orgId, collectionName);

      let qy = query(colRef, orderBy(...defaultOrderBy));
      if (filters.length) {
        filters.forEach(([f, op, v]) => (qy = query(qy, where(f, op, v))));
      }

      const unsub = onSnapshot(
        qy,
        (snap) => callback(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        (err) => console.error(`[${collectionName}] onSnapshot error:`, err)
      );

      return unsub;
    },

    /** CREATE */
    async create(...args) {
      // create(data) OR create(orgId, data)
      let orgId, data;
      if (typeof args[0] === "string") {
        orgId = resolveOrgArg(args[0]);
        data = args[1];
      } else {
        orgId = resolveOrgArg(null);
        data = args[0];
      }

      await waitForAuth();
      const colRef = orgCol(orgId, collectionName);

      const payload = { ...trimObj(data), createdAt: serverTimestamp() };
      try {
        const ref = await addDoc(colRef, payload);
        return ref.id;
      } catch (err) {
        console.error(`[${collectionName}] create error:`, err, {
          orgId,
          data: payload,
        });
        throw err;
      }
    },

    /** UPDATE */
    async update(...args) {
      // update(id, data) OR update(orgId, id, data)
      let orgId, id, data;
      if (typeof args[0] === "string" && typeof args[1] === "string") {
        orgId = resolveOrgArg(args[0]);
        id = args[1];
        data = args[2];
      } else {
        orgId = resolveOrgArg(null);
        id = args[0];
        data = args[1];
      }

      await waitForAuth();
      if (!id) throw new Error(`[${collectionName}] update: nedostaje ID`);

      try {
        await updateDoc(doc(db, "orgs", orgId, collectionName, id), {
          ...trimObj(data),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.error(`[${collectionName}] update error:`, err, { orgId, id, data });
        throw err;
      }
    },

    /** DELETE */
    async remove(...args) {
      // remove(id) OR remove(orgId, id)
      let orgId, id;
      if (typeof args[0] === "string" && typeof args[1] === "string") {
        orgId = resolveOrgArg(args[0]);
        id = args[1];
      } else {
        orgId = resolveOrgArg(null);
        id = args[0];
      }

      await waitForAuth();
      if (!id) throw new Error(`[${collectionName}] remove: nedostaje ID`);

      try {
        await deleteDoc(doc(db, "orgs", orgId, collectionName, id));
      } catch (err) {
        console.error(`[${collectionName}] remove error:`, err, { orgId, id });
        throw err;
      }
    },
  };
}

/* ====== KONKRETNI API-ji (org kolekcije) ====== */

// Članovi
export const ClanoviAPI = makeOrgCrud("clanovi");

// Vozila — sortiraj po registraciji
export const VozilaAPI = makeOrgCrud("vozila", {
  defaultOrderBy: ["registracija", "asc"],
});

// Događaji — sortiraj po početku (najnoviji gore)
export const DogadajiAPI = makeOrgCrud("dogadaji", {
  defaultOrderBy: ["pocetak", "desc"],
});

// Oprema (katalog) — po orgu, unikat po nazivu (naziv_ci)
const baseOprema = makeOrgCrud("oprema", { defaultOrderBy: ["naziv", "asc"] });

export const OpremaAPI = {
  ...baseOprema,

  /** Kreiraj opremu ako ne postoji; inače vrati postojeći ID.
   * Podržava: createIfNotExists(name) ili createIfNotExists(orgId, name)
   */
  async createIfNotExists(...args) {
    let orgId, name;
    if (typeof args[0] === "string" && typeof args[1] === "string") {
      orgId = resolveOrgArg(args[0]);
      name = args[1];
    } else {
      orgId = resolveOrgArg(null);
      name = args[0];
    }

    await waitForAuth();
    const naziv = (name || "").trim();
    if (!naziv) throw new Error("Naziv je obavezan.");

    const key = normalizeName(naziv);
    const colRef = orgCol(orgId, "oprema");
    const qy = query(colRef, where("naziv_ci", "==", key), limit(1));
    const snap = await getDocs(qy);

    if (!snap.empty) return snap.docs[0].id;

    const ref = await addDoc(colRef, {
      naziv,
      naziv_ci: key,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  },

  /** Update naziva (održava i naziv_ci).
   * Podržava: updateName(id, newName) ili updateName(orgId, id, newName)
   */
  async updateName(...args) {
    let orgId, id, newName;
    if (
      typeof args[0] === "string" &&
      typeof args[1] === "string" &&
      typeof args[2] === "string"
    ) {
      orgId = resolveOrgArg(args[0]);
      id = args[1];
      newName = args[2];
    } else {
      orgId = resolveOrgArg(null);
      id = args[0];
      newName = args[1];
    }

    await waitForAuth();
    const naziv = (newName || "").trim();
    if (!id) throw new Error("Nedostaje ID.");
    if (!naziv) throw new Error("Naziv je obavezan.");

    await updateDoc(doc(db, "orgs", orgId, "oprema", id), {
      naziv,
      naziv_ci: normalizeName(naziv),
      updatedAt: serverTimestamp(),
    });
  },

  /** (Opcionalno) Jednokratno popuni naziv_ci za postojeće dokumente bez njega. */
  async backfillNazivCi(...args) {
    let orgId;
    if (typeof args[0] === "string") orgId = resolveOrgArg(args[0]);
    else orgId = resolveOrgArg(null);

    await waitForAuth();
    const colRef = orgCol(orgId, "oprema");
    const snap = await getDocs(colRef);

    const updates = snap.docs
      .filter((d) => !d.data().naziv_ci)
      .map((d) =>
        updateDoc(doc(db, "orgs", orgId, "oprema", d.id), {
          naziv_ci: normalizeName(d.data().naziv || ""),
          updatedAt: serverTimestamp(),
        })
      );

    await Promise.all(updates);
    return updates.length;
  },
};

/* === Aktivnosti – KATEGORIJE (po DVD-u) === */
export const AktivnostiKategorijeAPI = makeOrgCrud("aktivnostiKategorije", {
  defaultOrderBy: ["naziv", "asc"],
});

/* === Aktivnosti (stavke unutar kategorija) — po DVD-u === */
const baseAktivnosti = makeOrgCrud("aktivnosti", {
  defaultOrderBy: ["naziv", "asc"],
});

export const AktivnostiAPI = {
  ...baseAktivnosti,

  /** Kreiraj aktivnost (bez kategorije) ako ne postoji; inače vrati postojeći ID.
   * Podržava: createIfNotExists(name) ili createIfNotExists(orgId, name)
   */
  async createIfNotExists(...args) {
    let orgId, name;
    if (typeof args[0] === "string" && typeof args[1] === "string") {
      orgId = resolveOrgArg(args[0]);
      name = args[1];
    } else {
      orgId = resolveOrgArg(null);
      name = args[0];
    }

    await waitForAuth();
    const naziv = (name || "").trim();
    if (!naziv) throw new Error("Naziv je obavezan.");

    const key = normalizeName(naziv);
    const colRef = orgCol(orgId, "aktivnosti");
    const qy = query(colRef, where("naziv_ci", "==", key), limit(1));
    const snap = await getDocs(qy);

    if (!snap.empty) return snap.docs[0].id;

    const ref = await addDoc(colRef, {
      naziv,
      naziv_ci: key,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  },

  /** Kreiraj aktivnost unutar kategorije (spriječi duplikate po kategoriji).
   * Podržava: createInCategory(kategorijaId, name) ili createInCategory(orgId, kategorijaId, name)
   */
  async createInCategory(...args) {
    let orgId, kategorijaId, name;

    if (
      typeof args[0] === "string" &&
      typeof args[1] === "string" &&
      typeof args[2] === "string"
    ) {
      orgId = resolveOrgArg(args[0]);
      kategorijaId = args[1];
      name = args[2];
    } else {
      orgId = resolveOrgArg(null);
      kategorijaId = args[0];
      name = args[1];
    }

    await waitForAuth();
    const naziv = (name || "").trim();
    if (!naziv || !kategorijaId) throw new Error("Nedostaje naziv ili kategorija.");
    const key = normalizeName(naziv);

    const colRef = orgCol(orgId, "aktivnosti");
    const qy = query(colRef, where("kategorijaId", "==", kategorijaId));
    const snap = await getDocs(qy);

    const dupe = snap.docs.find((d) => normalizeName(d.data().naziv) === key);
    if (dupe) return dupe.id;

    const ref = await addDoc(colRef, {
      naziv,
      naziv_ci: key,
      kategorijaId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  },

  async createIfNotExistsInCategory(...args) {
    return this.createInCategory(...args);
  },

  /** Update naziva
   * Podržava: updateName(id, newName) ili updateName(orgId, id, newName)
   */
  async updateName(...args) {
    let orgId, id, newName;
    if (
      typeof args[0] === "string" &&
      typeof args[1] === "string" &&
      typeof args[2] === "string"
    ) {
      orgId = resolveOrgArg(args[0]);
      id = args[1];
      newName = args[2];
    } else {
      orgId = resolveOrgArg(null);
      id = args[0];
      newName = args[1];
    }

    await waitForAuth();
    const naziv = (newName || "").trim();
    if (!naziv) throw new Error("Naziv je obavezan.");
    if (!id) throw new Error("Nedostaje ID.");

    await updateDoc(doc(db, "orgs", orgId, "aktivnosti", id), {
      naziv,
      naziv_ci: normalizeName(naziv),
      updatedAt: serverTimestamp(),
    });
  },

  /** Update naziva unutar kategorije (s provjerom duplikata)
   * Podržava: updateNameInCategory(id, kategorijaId, newName) ili updateNameInCategory(orgId, id, kategorijaId, newName)
   */
  async updateNameInCategory(...args) {
    let orgId, id, kategorijaId, newName;

    if (
      typeof args[0] === "string" &&
      typeof args[1] === "string" &&
      typeof args[2] === "string" &&
      typeof args[3] === "string"
    ) {
      orgId = resolveOrgArg(args[0]);
      id = args[1];
      kategorijaId = args[2];
      newName = args[3];
    } else {
      orgId = resolveOrgArg(null);
      id = args[0];
      kategorijaId = args[1];
      newName = args[2];
    }

    await waitForAuth();
    const naziv = (newName || "").trim();
    if (!id || !kategorijaId || !naziv) throw new Error("Nedostaju podaci za update.");
    const key = normalizeName(naziv);

    const colRef = orgCol(orgId, "aktivnosti");
    const qy = query(colRef, where("kategorijaId", "==", kategorijaId));
    const snap = await getDocs(qy);

    const dupe = snap.docs.find(
      (d) => d.id !== id && normalizeName(d.data().naziv) === key
    );
    if (dupe) throw new Error("U toj kategoriji već postoji aktivnost s tim imenom.");

    await updateDoc(doc(db, "orgs", orgId, "aktivnosti", id), {
      naziv,
      naziv_ci: key,
      kategorijaId,
      updatedAt: serverTimestamp(),
    });
  },

  async backfillNazivCi(...args) {
    let orgId;
    if (typeof args[0] === "string") orgId = resolveOrgArg(args[0]);
    else orgId = resolveOrgArg(null);

    await waitForAuth();
    const colRef = orgCol(orgId, "aktivnosti");
    const snap = await getDocs(colRef);

    const updates = snap.docs
      .filter((d) => !d.data().naziv_ci)
      .map((d) =>
        updateDoc(doc(db, "orgs", orgId, "aktivnosti", d.id), {
          naziv_ci: normalizeName(d.data().naziv || ""),
          updatedAt: serverTimestamp(),
        })
      );

    await Promise.all(updates);
    return updates.length;
  },
};

// Skladište — po DVD-u
export const SkladisteAPI = makeOrgCrud("skladiste");

// Knjiga zaduženja — po DVD-u
export const ZaduzenjaAPI = makeOrgCrud("zaduzenja");

// Kontrolna knjiga opreme — po DVD-u
export const KontrolnaKnjigaAPI = makeOrgCrud("kontrolnaKnjiga");

// ✅ NOVO: Atesti opreme — po DVD-u
export const AtestiAPI = makeOrgCrud("atesti", {
  defaultOrderBy: ["vrijediDoYMD", "asc"],
});

// Izvještaji sjednica — po DVD-u
export const IzvjestajiSjednicaAPI = makeOrgCrud("izvjestajiSjednica", {
  defaultOrderBy: ["datumYMD", "desc"],
});