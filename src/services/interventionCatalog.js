import {doc,runTransaction,serverTimestamp} from "firebase/firestore";
import {INTERVENTION_CATALOG_ID,interventionCatalogState,changeInterventionNodes} from "../pages/interventionCatalog.js";

export function changeInterventionCatalog(db,orgId,expectedVersion,change){
  if(!orgId)throw Error("Nema odabranog DVD-a.");
  const ref=doc(db,"orgs",orgId,"aktivnostiKategorije",INTERVENTION_CATALOG_ID);
  return runTransaction(db,async tx=>{
    const snap=await tx.get(ref);
    const current=interventionCatalogState(snap.exists()?snap.data():null);
    if(current.error)throw Error(current.error);
    if(current.version!==expectedVersion)throw Error("Katalog je u međuvremenu izmijenjen. Otvori stavku ponovno.");
    const nodes=changeInterventionNodes(current.nodes,change);
    tx.set(ref,{nodes,version:current.version+1,updatedAt:serverTimestamp()});
    return {nodes,version:current.version+1};
  });
}
