import {collection,doc,runTransaction,serverTimestamp} from "firebase/firestore";
import {canRecordPresence} from "../pages/terminalUtils.js";
export async function recordTerminalPresence(db,session,inside,reason=""){
  if(!canRecordPresence(session)||typeof inside!=="boolean")throw Error("Za ovu radnju trebaš ovlašten, povezan članski račun.");
  const note=String(reason).trim();
  if(note.length>200)throw Error("Razlog može imati najviše 200 znakova.");
  const {orgId,clanId,user}=session;
  const state=doc(db,"orgs",orgId,"terminalPresence",clanId);
  const log=doc(collection(db,"orgs",orgId,"terminalLog"));
  return runTransaction(db,async tx=>{
    const current=await tx.get(state);
    if((current.exists()&&current.data().inside===true)===inside)throw Error(inside?"Dolazak je već evidentiran.":"Nema otvorenog dolaska.");
    const common={clanId,uid:user.uid,inside,at:serverTimestamp()};
    tx.set(state,{...common,logId:log.id});
    tx.set(log,{...common,actorEmail:user.email.trim().toLowerCase(),reason:note});
  });
}
