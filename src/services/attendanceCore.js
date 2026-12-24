import {doc,collection,writeBatch,runTransaction,serverTimestamp} from "firebase/firestore";
import {isInterventionLocked} from "../pages/interventionLockUtils.js";
import {attendanceVersion,attendancePayload} from "../pages/attendanceUtils.js";

import {photoRef,validatePhotos} from "./interventionPhotos.js";
import {sameBookValue} from "./evidencijeCore.js";

// Compare the event's participant/time state in a transaction: never overwrite somebody else's newer attendance.
export function saveEventAttendanceInDb(db,orgId,event,drafts) {
  if(!orgId||!event?.id)throw Error("Događaj nije dostupan.");
  const ref=doc(db,"orgs",orgId,"dogadaji",event.id);
  return runTransaction(db,async tx=>{
    const snapshot=await tx.get(ref);
    if(!snapshot.exists())throw Error("Događaj više ne postoji.");
    const latest=snapshot.data();
    if(isInterventionLocked(latest))throw Error("Intervencija je zaključana.");
    if(!sameBookValue(latest.interventionLock??null,event.interventionLock??null))throw Error("Status intervencije se u međuvremenu promijenio. Ponovno otvori zapis.");
    if(attendanceVersion(latest)!==attendanceVersion(event))throw Error("Događaj je u međuvremenu izmijenjen. Zatvori i ponovno otvori vrijeme članova.");
    const updated=attendancePayload(latest,drafts);
    tx.update(ref,{...updated,updatedAt:serverTimestamp()});
  });
}

// General event edits must not overwrite an attendance edit committed while saving.
export function saveEventDetailsInDb(db,orgId,event,payload,images){
  if(!orgId||!event?.id)throw Error("Događaj nije dostupan.");
  const ref=doc(db,"orgs",orgId,"dogadaji",event.id);
  return runTransaction(db,async tx=>{
    const snapshot=await tx.get(ref);
    if(!snapshot.exists())throw Error("Događaj više ne postoji.");
    if(isInterventionLocked(snapshot.data()))throw Error("Intervencija je zaključana.");
    if(attendanceVersion(snapshot.data())!==attendanceVersion(event))throw Error("Vrijeme ili članovi su u međuvremenu izmijenjeni. Osvježi prikaz i pokušaj ponovno.");
    if(!sameBookValue(snapshot.data().updatedAt??null,event.updatedAt??null))throw Error("Događaj je u međuvremenu izmijenjen. Ponovno otvori događaj.");
    const fields=Object.fromEntries(Object.entries(payload).map(([k,v])=>[k,typeof v==="string"?v.trim():v]));
    if(images!==undefined){
      validatePhotos(images);
      if(!sameBookValue(snapshot.data().updatedAt??null,event.updatedAt??null)||Number(snapshot.data().intervencijaFotoCount||0)!==Number(event.intervencijaFotoCount||0))throw Error("Fotografije su u međuvremenu izmijenjene. Ponovno otvori događaj.");
      const attachment=await tx.get(photoRef(ref));
      if(images.length)tx.set(photoRef(ref),{images,updatedAt:serverTimestamp()});
      else if(attachment.exists())tx.delete(photoRef(ref));
      fields.intervencijaFotoCount=images.length;
    }
    tx.update(ref,{...fields,updatedAt:serverTimestamp()});
  });
}

export function createEventWithPhotosInDb(db,orgId,payload,images){
  validatePhotos(images);
  if(!orgId)throw Error("Društvo nije dostupno.");
  const ref=doc(collection(db,"orgs",orgId,"dogadaji"));
  const batch=writeBatch(db);
  batch.set(ref,{...Object.fromEntries(Object.entries(payload).map(([k,v])=>[k,typeof v==="string"?v.trim():v])),intervencijaFotoCount:images.length,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
  if(images.length)batch.set(photoRef(ref),{images,updatedAt:serverTimestamp()});
  return batch.commit().then(()=>ref.id);
}
