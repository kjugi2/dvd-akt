import {activeInventoryRows} from "../pages/inventoryRemoval.js";
// Firestore: imovina je živi popis, inventure su zasebne povijesne snimke.
// Funkcija prima db i uid kako bi isti kod radio u aplikaciji i Emulatoru.
import {
  collection, doc, getDocFromServer, getDocsFromServer, onSnapshot, query, where,
  runTransaction, serverTimestamp, setDoc,
} from "firebase/firestore";

import {locationChanged,normalizeInventoryCode,locationPayload,locationConfigId,assetLocationKey,locationKey,locationEditPlan} from "../pages/inventoryLocations.js";
import {currentFault,inventoryFaultStatus} from "../pages/operativaUtils.js";

import {DEFAULT_INVENTORY_PREFIXES,normalizeNumberingSettings,validateCategorySettings,normalizeHiddenCategories,categoryPlan,activeInventoryCategories,inventorySeries,formatInventoryNumber} from "../pages/inventoryNumbering.js";
export const INV_PREFIX = DEFAULT_INVENTORY_PREFIXES;

const orgCollection = (db, orgId, name) => collection(db, "orgs", orgId, name);
const assetFields = ["naziv","kategorija","proizvodac","model","serijski","kolicina","jedinica",
  "lokacija","voziloId","podlokacija","godina","datumNabave","cijena","nacinNabave","stanje",
  "status","zaduzenaOsoba","zadnjaInventura","napomena"];
const pick = (obj, fields) => Object.fromEntries(fields.filter((key) => obj[key] !== undefined).map((key) => [key, obj[key]]));
const audit = (uid) => ({ updatedAt: serverTimestamp(), updatedBy: uid });
const created = (uid) => ({ ...audit(uid), createdAt: serverTimestamp(), createdBy: uid });
const docs = (snap) => snap.docs.map((d) => ({ ...d.data(), id: d.id }));

export function observeAssets(db, orgId, next, error) {
  return onSnapshot(orgCollection(db, orgId, "inventar"), (snap) => next(activeInventoryRows(docs(snap))), error);
}
export function observeCounters(db, orgId, next, error) {
  return onSnapshot(orgCollection(db, orgId, "inventarBrojaci"), (snap) =>
    next(Object.fromEntries(snap.docs.map((d) => [d.id, d.data().sequence]))), error);
}
const numberingRef=(db,orgId)=>doc(orgCollection(db,orgId,"inventarPostavke"),"numeriranje");
export function observeNumberingSettings(db,orgId,next,error){
  return onSnapshot(numberingRef(db,orgId),{includeMetadataChanges:true},snap=>{
    if(!snap.metadata.hasPendingWrites&&!snap.metadata.fromCache){const prefixes=normalizeNumberingSettings(snap.data()?.prefixes);next({prefixes,hidden:normalizeHiddenCategories(snap.data()?.hidden,prefixes),updatedAt:snap.data()?.updatedAt||null});}
  },error);
}
export async function saveNumberingSettings(db,orgId,uid,prefixes,expectedUpdatedAt=null,hidden){
  const ref=numberingRef(db,orgId);
  await runTransaction(db,async tx=>{
    const current=(await tx.get(ref)).data(),version=current?.updatedAt||null;
    if(version? !expectedUpdatedAt||!version.isEqual(expectedUpdatedAt) : expectedUpdatedAt)
      throw Error("Postavke je netko promijenio. Ponovno otvori karticu numeriranja.");
    const values=validateCategorySettings(prefixes,hidden??current?.hidden??[]);
    tx.set(ref,{...values,...audit(uid)});
  });
}
// Skrivanje/preimenovanje prvo zatvara staru kategoriju za novi unos.
// Oprema se premješta zasebnim transakcijama; identitet i oznake ostaju isti.
export async function changeInventoryCategory(db,orgId,uid,settings,action,name,target,prefix){
  const plan=categoryPlan(settings,action,name,target,prefix);
  if(action!=="move")await saveNumberingSettings(db,orgId,uid,plan.prefixes,settings.updatedAt,plan.hidden);
  if(!plan.moveTo)return 0;
  let moved=0;
  try{
    const rows=(await liveAssets(db,orgId)).filter(row=>row.kategorija===name);
    for(const row of rows){
      await saveAsset(db,orgId,uid,{id:row.id,updatedAt:row.updatedAt,kategorija:plan.moveTo});
      moved++;
    }
    return moved;
  }catch(error){
    throw Error("Premješteno stavki: "+moved+". Preostala oprema i inventarni brojevi su sačuvani. Ponovno odaberi premještanje skrivene kategorije. "+error.message);
  }
}
export function observeLocations(db,orgId,next,error){
  return onSnapshot(orgCollection(db,orgId,"inventarLokacije"),snap=>next(docs(snap)),error);
}
const locationRef=(db,orgId,name,vehicleId,id)=>doc(orgCollection(db,orgId,"inventarLokacije"),id||locationConfigId(name,vehicleId));
export async function saveLocation(db,orgId,uid,entry){
  const values=locationPayload(entry.name,entry.vehicleId,entry.positions);
  await setDoc(locationRef(db,orgId,values.name,values.vehicleId),{...values,...audit(uid)});
}
function ensureLocationVersion(snapshot,original){
  const current=snapshot.data()?.updatedAt||null,expected=original?.updatedAt||null;
  if(current ? !expected||!current.isEqual(expected) : !!expected)
    throw Error("Lokaciju je netko promijenio. Zatvori i ponovno otvori uređivanje.");
}
async function liveAssets(db,orgId){return activeInventoryRows(docs(await getDocsFromServer(orgCollection(db,orgId,"inventar"))));}
const moveSignature=m=>JSON.stringify([m.id,m.from,m.to]);
// Each move is its own guarded transaction with an immutable movement record.
// If the network fails after some moves, no equipment is lost and the old
// definition is not retired. The remaining items are still visible.
export async function editInventoryLocation(db,orgId,uid,{original,name,vehicleId,rows,approvedMoves=[]}){
  const assets=await liveAssets(db,orgId);
  const plan=locationEditPlan(original,name,vehicleId,rows,assets);
  const {values,moves}=plan, targetKey=locationKey(values.name,values.vehicleId);
  if(JSON.stringify(moves.map(moveSignature).sort())!==JSON.stringify(approvedMoves.map(moveSignature).sort()))
    throw Error("Oprema na lokaciji se promijenila. Ponovno otvori uređivanje i potvrdi novi popis.");
  const source=original?locationRef(db,orgId,original.name,original.vehicleId,original.id):null;
  const renamed=!!original&&original.key!==targetKey;
  const destination=original&&!renamed?source:locationRef(db,orgId,values.name,values.vehicleId);
  if(source)ensureLocationVersion(await getDocFromServer(source),original);
  const targetSnapshot=await getDocFromServer(destination);
  if(!original||renamed){
    if((targetSnapshot.exists()&&targetSnapshot.data().hidden!==true)||assets.some(a=>assetLocationKey(a)===targetKey))throw Error("Lokacija s tim nazivom već postoji.");
  }
  let moved=0;
  try{
    for(const move of moves){
      // saveAsset reads the asset again and refuses a stale version.
      // Only the position fields are changed, not the equipment itself.
      await saveAsset(db,orgId,uid,{id:move.id,updatedAt:move.updatedAt,expectedLocation:move.from,...move.to});
      moved++;
    }
    const latest=await liveAssets(db,orgId);
    if(original){
      const done=new Map(moves.map(m=>[m.id,m.to]));
      const allowed=new Set(values.positions);
      if(latest.some(a=>assetLocationKey(a)===original.key&&
        (renamed || a.lokacija!==values.name || (a.podlokacija&&!allowed.has(a.podlokacija)) ||
         (done.has(a.id)&&locationChanged(a,done.get(a.id))))))
        throw Error("Na lokaciju je u međuvremenu dodana oprema. Ponovno otvori uređivanje.");
    }
    await runTransaction(db,async tx=>{
      const before=source?await tx.get(source):null;
      const target=source===destination?before:await tx.get(destination);
      if(before)ensureLocationVersion(before,original);
      const oldTarget=targetSnapshot.data()?.updatedAt||null,nowTarget=target.data()?.updatedAt||null;
      if(oldTarget? !nowTarget||!oldTarget.isEqual(nowTarget):!!nowTarget)
        throw Error("Odredišna lokacija je promijenjena. Ponovno otvori uređivanje.");
      tx.set(destination,{...values,...audit(uid)});
      if(renamed)tx.set(source,{name:original.name,vehicleId:"",positions:[],hidden:true,...audit(uid)});
    });
    return values;
  }catch(error){
    if(moved)throw Error("Premješteno stavki: "+moved+". Lokacija nije dovršena; oprema i povijest su sačuvane. Osvježi prikaz. "+error.message);
    throw error;
  }
}
export async function removeInventoryLocation(db,orgId,uid,original){
  if(original.vehicleId)throw Error("Vozilo se uređuje u modulu Vozila.");
  if((await liveAssets(db,orgId)).some(a=>assetLocationKey(a)===original.key))throw Error("Prvo premjesti opremu na drugu lokaciju.");
  const ref=locationRef(db,orgId,original.name,"",original.id);
  await runTransaction(db,async tx=>{
    ensureLocationVersion(await tx.get(ref),original);
    tx.set(ref,{name:original.name,vehicleId:"",positions:[],hidden:true,...audit(uid)});
  });
}
export async function saveAsset(db, orgId, uid, data) {
  const values = pick(data, assetFields);
  if (data.numberMode || data.id) return saveFlexibleAsset(db,orgId,uid,data,values);
  const prefix = INV_PREFIX[data.kategorija];
  const settings=await getDocFromServer(numberingRef(db,orgId));
  const configured={prefixes:normalizeNumberingSettings(settings.data()?.prefixes),hidden:settings.data()?.hidden||[]};
  if(!activeInventoryCategories(configured).includes(data.kategorija))throw Error("Odaberi aktivnu kategoriju.");
  if(!prefix)return saveFlexibleAsset(db,orgId,uid,{...data,numberMode:"auto"},values);
  // Stari pozivi bez numberMode zadržavaju klasičan identitet samo dok je
  // odabrana zadana serija; prilagođena oznaka koristi stabilan identitet.
  if(inventorySeries(data.kategorija,settings.data()?.prefixes).prefix!==prefix)
    return saveFlexibleAsset(db,orgId,uid,{...data,numberMode:"auto"},values);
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

// Stabilni identitet ne ovisi o inventarnom broju. Sve upotrijebljene
// oznake ostaju rezervirane istom predmetu i nakon promjene vidljive oznake.
async function saveFlexibleAsset(db,orgId,uid,data,values){
  const col=orgCollection(db,orgId,"inventar"), marks=orgCollection(db,orgId,"inventarOznake");
  const ref=data.id?doc(col,data.id):doc(col,"item_"+doc(col).id);
  // Dijeljeni prefiks koriste i različite kategorije. U emulatoru se utrka
  // ponekad vrati kao permission-denied umjesto standardnog konflikta.
  for(let attempt=0;attempt<5;attempt++){
    let attemptedCounter,attemptedSequence;
    try{return await runTransaction(db,async tx=>{
    const snap=await tx.get(ref), current=snap.exists()?snap.data():null;
    if(data.id&&(!current||current.removedAt))throw Error("Stavka više ne postoji u živom inventaru.");
    if(!data.id&&current)throw Error("Stavka već postoji.");
    if(current&&data.expectedLocation&&locationChanged(current,data.expectedLocation))throw Error("Lokacija stavke se promijenila. Ponovno otvori uređivanje.");
    if(current&&data.updatedAt&&!current.updatedAt?.isEqual(data.updatedAt))throw Error("Stavku je netko izmijenio. Ponovno otvori uređivanje.");
    if(current&&currentFault(current)&&(("stanje" in values&&values.stanje!==current.stanje)||("status" in values&&values.status!==current.status)))throw Error("Prvo evidentiraj popravak otvorenog kvara.");
    if(current&&values.status!=="Rashodovano"&&inventoryFaultStatus(current)!==inventoryFaultStatus({...current,...values}))throw Error("Promjenu neispravnosti evidentiraj kroz prijavu kvara ili popravka.");
    const mode=data.numberMode||"keep";
    const category=values.kategorija||current?.kategorija;
    const settings=(!current||category!==current.kategorija||mode==="auto")?await tx.get(numberingRef(db,orgId)):null;
    if(settings&&(!current||category!==current.kategorija)&&!activeInventoryCategories({prefixes:normalizeNumberingSettings(settings.data()?.prefixes),hidden:settings.data()?.hidden||[]}).includes(category))throw Error("Odaberi aktivnu kategoriju opreme.");
    let inv=current?.inv||"",counter=null,sequence=0,markRef=null,mark=null;
    async function checkCode(code){
      const index=doc(marks,code),oldRef=doc(col,code);
      const [m,old]=await Promise.all([tx.get(index),tx.get(oldRef)]);
      return {index,m,available:(!m.exists()||m.data().assetId===ref.id)&&(!old.exists()||oldRef.id===ref.id)};
    }
    if(mode==="later"&&!current)inv="";
    if(mode==="manual"){
      inv=normalizeInventoryCode(data.numberInput);
      const result=await checkCode(inv);if(!result.available)throw Error("Taj inventarni broj već je dodijeljen drugoj stavci.");
      markRef=result.index;mark=result.m;
    }
    if(mode==="auto"){
      const {prefix,key}=inventorySeries(category,settings?.data()?.prefixes);
      counter=doc(orgCollection(db,orgId,"inventarBrojaci"),key);
      const count=await tx.get(counter);sequence=count.exists()?count.data().sequence:0;
      let found=false;
      for(let i=0;i<50;i++){
        sequence++;const code=formatInventoryNumber(prefix,sequence),result=await checkCode(code);
        if(result.available&&!result.m.exists()&&code!==ref.id){inv=code;markRef=result.index;mark=result.m;found=true;break;}
      }
      if(!found)throw Error("Nema slobodnog broja u sljedećih 50 oznaka. Odaberi ručni unos.");
      attemptedCounter=counter;attemptedSequence=sequence;
    }
    if(current&&current.inv&&!inv)throw Error("Dodijeljeni broj nije moguće ukloniti, samo zamijeniti.");
    if(markRef&&!mark.exists())tx.set(markRef,{assetId:ref.id,createdAt:serverTimestamp(),createdBy:uid});
    if(counter)tx.set(counter,{sequence,lastAssetId:ref.id,updatedAt:serverTimestamp()});
    const patch={...values,inv,...audit(uid)};
    if(current&&inv!==current.inv&&current.inv)patch.previousInv=[...(current.previousInv||[]),current.inv];
    if(current&&locationChanged(current,{...current,...values})){
      const from={lokacija:current.lokacija||"",voziloId:current.voziloId||"",podlokacija:current.podlokacija||""};
      const to={lokacija:values.lokacija??from.lokacija,voziloId:values.voziloId??from.voziloId,podlokacija:values.podlokacija??from.podlokacija};
      const movement=doc(orgCollection(db,orgId,"inventarPremjestanja"));
      patch.movementId=movement.id;
      tx.set(movement,{assetId:ref.id,naziv:values.naziv||current.naziv,inv,from,to,kolicina:current.kolicina,jedinica:current.jedinica,createdAt:serverTimestamp(),createdBy:uid});
    }
    if(current)tx.update(ref,patch);
    else tx.set(ref,{...patch,prefix:"",sequence:0,...created(uid)});
    return ref.id;
    });}catch(error){
      if(data.numberMode!=="auto"||error.code!=="permission-denied"||!attemptedCounter||attempt===4)throw error;
      let latest;try{latest=await getDocFromServer(attemptedCounter);}catch{throw error;}
      if(!latest.exists()||latest.data().sequence<attemptedSequence)throw error;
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
