import {doc,runTransaction,serverTimestamp} from "firebase/firestore";
import {attendanceVersion,attendancePayload} from "../pages/attendanceUtils.js";

// Compare the event's participant/time state in a transaction: never overwrite somebody else's newer attendance.
export function saveEventAttendanceInDb(db,orgId,event,drafts) {
  if(!orgId||!event?.id)throw Error("Događaj nije dostupan.");
  const ref=doc(db,"orgs",orgId,"dogadaji",event.id);
  return runTransaction(db,async tx=>{
    const snapshot=await tx.get(ref);
    if(!snapshot.exists())throw Error("Događaj više ne postoji.");
    const latest=snapshot.data();
    if(attendanceVersion(latest)!==attendanceVersion(event))throw Error("Događaj je u međuvremenu izmijenjen. Zatvori i ponovno otvori vrijeme članova.");
    const updated=attendancePayload(latest,drafts);
    tx.update(ref,{...updated,updatedAt:serverTimestamp()});
  });
}

// General event edits must not overwrite an attendance edit committed while saving.
export function saveEventDetailsInDb(db,orgId,event,payload){
  if(!orgId||!event?.id)throw Error("Događaj nije dostupan.");
  const ref=doc(db,"orgs",orgId,"dogadaji",event.id);
  return runTransaction(db,async tx=>{
    const snapshot=await tx.get(ref);
    if(!snapshot.exists())throw Error("Događaj više ne postoji.");
    if(attendanceVersion(snapshot.data())!==attendanceVersion(event))throw Error("Vrijeme ili članovi su u međuvremenu izmijenjeni. Osvježi prikaz i pokušaj ponovno.");
    const fields=Object.fromEntries(Object.entries(payload).map(([k,v])=>[k,typeof v==="string"?v.trim():v]));
    tx.update(ref,{...fields,updatedAt:serverTimestamp()});
  });
}
