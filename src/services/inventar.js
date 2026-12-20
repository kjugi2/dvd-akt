// Firestore: imovina je živi popis, inventure su zasebne povijesne snimke.
// Funkcija prima db i uid kako bi isti kod radio u aplikaciji i Emulatoru.
import {
  collection, doc, getDocFromServer, getDocsFromServer, onSnapshot, query, where,
  runTransaction, serverTimestamp, setDoc,
} from "firebase/firestore";

import {currentFault,inventoryFaultStatus} from "../pages/operativaUtils.js";

export const INV_PREFIX = {
  "Armature": "A", "Cijevi": "C", "Agregati": "AG", "Motorne pile": "MP",
  "Pjenilo": "P", "Gorivo i mazivo": "GM", "Osobna zaštitna oprema": "OZO",
  "Ostala oprema": "OO", "Informatička oprema": "IO", "Baterije i punjači": "BP",
  "Alati": "AL",
};

const orgCollection = (db, orgId, name) => collection(db, "orgs", orgId, name);
const assetFields = ["naziv","kategorija","proizvodac","model","serijski","kolicina","jedinica",
  "lokacija","voziloId","podlokacija","godina","datumNabave","cijena","nacinNabave","stanje",
  "status","zaduzenaOsoba","zadnjaInventura","napomena"];
const pick = (obj, fields) => Object.fromEntries(fields.filter((key) => obj[key] !== undefined).map((key) => [key, obj[key]]));
const audit = (uid) => ({ updatedAt: serverTimestamp(), updatedBy: uid });
const created = (uid) => ({ ...audit(uid), createdAt: serverTimestamp(), createdBy: uid });
const docs = (snap) => snap.docs.map((d) => ({ ...d.data(), id: d.id }));

export function observeAssets(db, orgId, next, error) {
  return onSnapshot(orgCollection(db, orgId, "inventar"), (snap) => next(docs(snap)), error);
}
export function observeCounters(db, orgId, next, error) {
  return onSnapshot(orgCollection(db, orgId, "inventarBrojaci"), (snap) =>
    next(Object.fromEntries(snap.docs.map((d) => [d.id, d.data().sequence]))), error);
}
export async function saveAsset(db, orgId, uid, data) {
  const values = pick(data, assetFields);
  if (data.id) {
    const ref = doc(orgCollection(db, orgId, "inventar"), data.id);
    await runTransaction(db, async (tx) => {
      const current = await tx.get(ref);
      if (!current.exists()) throw new Error("Stavka više ne postoji.");
      if (data.updatedAt && !current.data().updatedAt?.isEqual(data.updatedAt))
        throw new Error("Stavku je netko u međuvremenu izmijenio. Ponovno otvori uređivanje.");
      if(currentFault(current.data()) && (("stanje" in values&&values.stanje!==current.data().stanje)||("status" in values&&values.status!==current.data().status)))
        throw new Error("Oprema ima otvoren kvar. Evidentiraj popravak u operativnom stanju prije promjene statusa.");
      if(values.status!=="Rashodovano"&&inventoryFaultStatus(current.data())!==inventoryFaultStatus({...current.data(),...values}))
        throw new Error("Promjenu neispravnosti evidentiraj kroz prijavu kvara ili popravka.");
      tx.update(ref, { ...values, ...audit(uid) });
    });
    return data.id;
  }
  const prefix = INV_PREFIX[data.kategorija];
  if (!prefix) throw new Error("Odaberi kategoriju.");
  const counterRef = doc(orgCollection(db, orgId, "inventarBrojaci"), prefix);
  // Dva korisnika mogu pokušati dodijeliti isti sljedeći broj. Emulator
  // ponekad takav konflikt vrati kao PERMISSION_DENIED umjesto ABORTED.
  // Pokušavamo ponovno SAMO ako svježe čitanje potvrdi da je drugi
  // upis zaista pomaknuo brojač. Pravila ostaju potpuno ista.
  for (let attempt = 0; attempt < 5; attempt++) {
    let attemptedSequence;
    try {
      return await runTransaction(db, async (tx) => {
        const counter = await tx.get(counterRef);
        const sequence = (counter.exists() ? counter.data().sequence : 0) + 1;
        attemptedSequence = sequence;
        const inv = prefix + String(sequence).padStart(3, "0");
        const ref = doc(orgCollection(db, orgId, "inventar"), inv);
        // Pravila zahtijevaju da stavka još ne postoji i da se brojač
        // i pripadajuća nova stavka upišu zajedno.
        tx.set(ref, { ...values, inv, prefix, sequence, ...created(uid) });
        tx.set(counterRef, { sequence, lastAssetId: inv, updatedAt: serverTimestamp() });
        return inv;
      });
    } catch (error) {
      if (error.code !== "permission-denied" || !attemptedSequence || attempt === 4) throw error;
      let latest;
      try { latest = await getDocFromServer(counterRef); }
      catch { throw error; }
      if (!latest.exists() || latest.data().sequence < attemptedSequence) throw error;
      // Broj je dodijeljen drugom korisniku; nova transakcija čita novi broj.
    }
  }
}

// Svako spremanje radne inventure stvara nepromjenjiv skup manjih dokumenata.
// Tek nakon što svi dijelovi stignu na server transakcija prebacuje pokazivač.
// Prekid mreže ne može zamijeniti prethodno potpuno spremljenu snimku.
const sessionFields = ["date","orgName","scopeKey","scopeLabel","category","commission","note",
  "previousDate","previousId","previousRevision","correctionReason"];
const rowFields = [...assetFields, "id","inv","locationLabel","previousQty","priorPresent",
  "actual","actualCondition","actualNote","inactive","inactiveReason"];
const CHUNK_SIZE = 20;
const normalizeRow = (r) => pick(r, rowFields);
const sessionValues = (session) => ({ ...pick(session,sessionFields), commission: Array.from(session.commission || [], (v) => String(v ?? "")) });
const sessionRef = (db, orgId, id) => doc(orgCollection(db, orgId, "inventure"), id);
const rowCollection = (ref) => collection(ref, "stavke");

async function readRows(ref, manifest) {
  if (!manifest.generation) return [];
  const snap = await getDocsFromServer(query(rowCollection(ref), where("generation", "==", manifest.generation)));
  const chunks = snap.docs.map((d) => d.data()).sort((a,b) => a.index - b.index);
  if (chunks.length !== manifest.chunkCount || chunks.some((chunk,i) => chunk.index !== i || !Array.isArray(chunk.rows)))
    throw new Error("Snimka inventure nije potpuna. Ponovno učitaj podatke.");
  const rows = chunks.flatMap((chunk) => chunk.rows);
  if (rows.length !== manifest.rowCount) throw new Error("Broj spremljenih stavki ne odgovara zapisniku.");
  return rows;
}

export async function loadInventoryRows(db, orgId, record) {
  return readRows(sessionRef(db,orgId,record.id),record);
}

export async function loadInventories(db, orgId) {
  const parents = docs(await getDocsFromServer(orgCollection(db, orgId, "inventure")))
    .filter((s) => s.status !== "cancelled");
  const sessions = await Promise.all(parents.map(async (s) => ({
    ...s, docId: s.id, rows: await readRows(sessionRef(db,orgId,s.id),s),
    completedAt: s.lockedAt?.toDate().toISOString() || "",
    correction: !!s.correctsId,
  })));
  const byDoc = new Map(sessions.map((s) => [s.docId,s]));
  const withPrevious = (s) => ({ ...s, previousRows: byDoc.get(s.previousId)?.rows || [] });
  const grouped = new Map();
  for (const s of sessions.filter((s) => s.status === "locked")) {
    const key = s.rootId || s.docId;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(withPrevious(s));
  }
  const archive = [...grouped.entries()].map(([id, versions]) => {
    versions.sort((a,b) => a.revision - b.revision || a.completedAt.localeCompare(b.completedAt));
    const latest = versions.at(-1);
    return { ...latest, id, versions: versions.slice(0,-1).map((s) => ({ ...s, id })) };
  }).sort((a,b) => b.date.localeCompare(a.date) || b.completedAt.localeCompare(a.completedAt));
  const drafts = sessions.filter((s) => s.status === "draft").map(withPrevious);
  return { archive, drafts };
}

export async function createInventory(db, orgId, uid, data, source = null) {
  // Izvor korekcije je fizički ID zaključane revizije, a ne grupni ID arhive.
  const ref = doc(orgCollection(db, orgId, "inventure"));
  const head = {
    ...sessionValues(data), mode: data.mode, status: "draft",
    correctsId: source?.docId || "", rootId: source?.rootId || ref.id,
    revision: source ? source.revision + 1 : 1,
    generation: "", chunkCount: 0, rowCount: 0, editVersion: 0,
    ...created(uid),
  };
  await setDoc(ref, head);
  return { ...data, ...head, id: ref.id, docId: ref.id, correction: !!source };
}

export async function saveInventory(db, orgId, uid, session) {
  const ref = sessionRef(db, orgId, session.docId);
  const rows = session.rows.map(normalizeRow);
  const generation = doc(rowCollection(ref)).id;
  const chunkCount = Math.ceil(rows.length / CHUNK_SIZE);
  // Individualni upisi izbjegavaju ograničenja poziva sigurnosnih pravila za velike batch-eve.
  for (let index = 0; index < chunkCount; index++) {
    await setDoc(doc(rowCollection(ref), generation + "_" + index), {
      generation, index, rows: rows.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE),
    });
  }
  const manifest = { generation, chunkCount, rowCount: rows.length, editVersion: session.editVersion + 1 };
  await readRows(ref, manifest);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists() || snap.data().status !== "draft" || snap.data().editVersion !== session.editVersion)
      throw new Error("Inventura je izmijenjena na drugom uređaju ili zaključana. Ponovno učitaj podatke prije spremanja.");
    tx.update(ref, { ...sessionValues(session), ...manifest, ...audit(uid) });
  });
  return { ...session, ...manifest, rows };
}

export async function closeInventory(db, orgId, uid, session, status) {
  if (!["locked","cancelled"].includes(status)) throw new Error("Nepoznat status inventure.");
  if (status === "locked" && (!session.generation || !session.rowCount))
    throw new Error("Prvo spremi sve stavke inventure.");
  const ref = sessionRef(db,orgId,session.docId);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists() || snap.data().status !== "draft" || snap.data().editVersion !== session.editVersion)
      throw new Error("Inventura je izmijenjena. Ponovno učitaj podatke.");
    tx.update(ref, { status, editVersion: session.editVersion + 1, ...audit(uid),
      ...(status === "locked" ? { lockedAt: serverTimestamp(), lockedBy: uid } : {}) });
  });
}
