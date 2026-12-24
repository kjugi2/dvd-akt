import {collection,doc,runTransaction,serverTimestamp,writeBatch} from "firebase/firestore";
import {cleanBoard,cleanOrgSettings} from "../pages/communicationUtils.js";
const ref=(db,org,col,id)=>doc(db,"orgs",org,col,id);
const stale=()=>Error("Podaci su se promijenili. Osvježi prikaz i pokušaj ponovno.");
const sameStamp=(a,b)=>a==null?b==null:!!b&&a.isEqual(b);
export function saveAnnouncement(db,session,form,original=null){
  const {orgId,user}=session;
  const target=original?ref(db,orgId,"oglasnaPloca",original.id):doc(collection(db,"orgs",orgId,"oglasnaPloca"));
  const value=cleanBoard(form);
  return runTransaction(db,async tx=>{
    const snap=await tx.get(target);
    if(original){
      if(!snap.exists()||snap.data().revision!==original.revision)throw stale();
      // A revision is deliberately not another push dispatch.
      tx.update(target,{...value,notify:snap.data().notify,archived:!!form.archived,revision:original.revision+1,updatedBy:user.uid,updatedAt:serverTimestamp()});
    }else{
      if(snap.exists())throw stale();
      tx.set(target,{...value,archived:false,revision:1,createdBy:user.uid,createdAt:serverTimestamp(),updatedBy:user.uid,updatedAt:serverTimestamp()});
    }
  });
}
export function deleteAnnouncement(db,session,original){
  const target=ref(db,session.orgId,"oglasnaPloca",original.id);
  return runTransaction(db,async tx=>{const snap=await tx.get(target);if(!snap.exists()||snap.data().revision!==original.revision)throw stale();tx.delete(target);});
}
export function saveOrgSettings(db,session,form,original){
  const target=ref(db,session.orgId,"postavkeDrustva","main"),value=cleanOrgSettings(form);
  return runTransaction(db,async tx=>{
    const snap=await tx.get(target);
    if(!sameStamp(snap.data()?.updatedAt,original?.updatedAt))throw stale();
    tx.set(target,{...value,updatedBy:session.user.uid,updatedAt:serverTimestamp()});
  });
}
export async function markNoticesRead(db,session,keys){
  const unique=[...new Set(keys)].filter(k=>typeof k==="string"&&k.length>0&&k.length<=900&&!k.includes("/"));
  // Stay within the Firestore per-batch rule look-up budget even without caching.
  for(let i=0;i<unique.length;i+=5){
    const batch=writeBatch(db);
    for(const key of unique.slice(i,i+5))batch.set(doc(db,"orgs",session.orgId,"noticeState",session.user.uid,"read",key),{at:serverTimestamp()});
    await batch.commit();
  }
}
