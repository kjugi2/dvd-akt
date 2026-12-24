import {doc,runTransaction,serverTimestamp} from "firebase/firestore";
import {isInterventionLocked} from "../pages/interventionLockUtils.js";
import {sameBookValue} from "./evidencijeCore.js";

// A transition is separate from changing content. Compare the displayed version
// inside the transaction so a concurrent edit cannot be silently finalized.
export function setInterventionLockInDb(db,orgId,event,locked,uid){
  if(!orgId||!event?.id||!uid||typeof locked!=="boolean")throw Error("Intervencija nije dostupna.");
  const ref=doc(db,"orgs",orgId,"dogadaji",event.id);
  return runTransaction(db,async tx=>{
    const snapshot=await tx.get(ref);
    if(!snapshot.exists())throw Error("Intervencija više ne postoji.");
    const latest=snapshot.data();
    if(isInterventionLocked(latest)===locked)throw Error("Status se u međuvremenu promijenio. Osvježi prikaz.");
    const {id:_displayId,...displayed}=event;
    const {id:_storedId,...stored}=latest;
    if(!sameBookValue(stored,displayed))throw Error("Intervencija je u međuvremenu izmijenjena. Ponovno pregledaj zapis.");
    tx.update(ref,{interventionLock:{locked,at:serverTimestamp(),by:uid},updatedAt:serverTimestamp()});
  });
}
