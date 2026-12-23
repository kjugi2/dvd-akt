import {collection,doc,runTransaction,serverTimestamp} from "firebase/firestore";
import {planningPayload,taskPayload,proposalDecision,planningTaskId} from "../pages/planningUtils.js";
// The service never trusts a proposal's status from the screen. Transaction +
 // paired rules enforce one task per proposal and preserve the original author.
export function createPlanningService(db){
 const col=(org,name)=>collection(db,"orgs",org,name);
 const ref=(org,name,id)=>doc(col(org,name),id);
 const audit=(uid,creating=false)=>({updatedBy:uid,updatedAt:serverTimestamp(),...(creating?{createdBy:uid,createdAt:serverTimestamp()}:{})});
 const fresh=(snap,old)=>snap.exists()&&old?.updatedAt?.isEqual(snap.data().updatedAt);
 const check=(snap,old)=>{if(!fresh(snap,old))throw Error("Zapis je izmijenjen. Osvježi prikaz i pokušaj ponovno.");};
 async function saveProposal(org,uid,authorName,form,old=null){
  const payload=planningPayload(form),r=old?ref(org,"prijedlozi",old.id):doc(col(org,"prijedlozi"));
  await runTransaction(db,async tx=>{
   if(old){const snap=await tx.get(r);check(snap,old);if(snap.data().status!=="Novi"||snap.data().taskId||snap.data().createdBy!==uid)throw Error("Prijedlog se više ne može uređivati.");tx.update(r,{...payload,...audit(uid)});}
   else tx.set(r,{...payload,authorName,status:"Novi",taskId:"",decisionNote:"",...audit(uid,true)});
  });return r.id;
 }
 async function decision(org,uid,old,form){
  const payload=proposalDecision(form),r=ref(org,"prijedlozi",old.id);
  return runTransaction(db,async tx=>{const snap=await tx.get(r);check(snap,old);if(snap.data().taskId||snap.data().status==="Povučen")throw Error("Prijedlog je zatvoren.");tx.update(r,{...payload,...audit(uid)});});
 }
 async function withdraw(org,uid,old){
  const r=ref(org,"prijedlozi",old.id);
  return runTransaction(db,async tx=>{const snap=await tx.get(r);check(snap,old);const data=snap.data();if(data.createdBy!==uid||data.status!=="Novi"||data.taskId)throw Error("Prijedlog se više ne može povući.");tx.update(r,{status:"Povučen",...audit(uid)});});
 }
 async function saveTask(org,uid,authorName,form,members,old=null){
  const payload=taskPayload(form,members,old),r=old?ref(org,"zadaci",old.id):doc(col(org,"zadaci"));
  await runTransaction(db,async tx=>{
   if(old){const snap=await tx.get(r);check(snap,old);tx.update(r,{...payload,...audit(uid)});}
   else tx.set(r,{...payload,authorName,proposalId:"",...audit(uid,true)});
  });return r.id;
 }
 async function convert(org,uid,authorName,proposal,form,members){
  const payload=taskPayload(form,members),p=ref(org,"prijedlozi",proposal.id),r=ref(org,"zadaci",planningTaskId(proposal.id));
  await runTransaction(db,async tx=>{
   const ps=await tx.get(p),ts=await tx.get(r);check(ps,proposal);
   if(ts.exists()||ps.data().taskId||!["Novi","Prihvaćen"].includes(ps.data().status))throw Error("Prijedlog je već obrađen.");
   tx.set(r,{...payload,authorName,proposalId:p.id,...audit(uid,true)});
   tx.update(p,{status:"U zadacima",taskId:r.id,...audit(uid)});
  });return r.id;
 }
 async function remove(org,name,row){
  if(!["zadaci","prijedlozi"].includes(name))throw Error("Nepoznata evidencija.");
  const r=ref(org,name,row.id);
  return runTransaction(db,async tx=>{const snap=await tx.get(r);check(snap,row);if(snap.data().taskId||snap.data().proposalId)throw Error("Povezani zapis ostaje u povijesti. Koristi otkazivanje zadatka.");tx.delete(r);});
 }
 return {saveProposal,decision,withdraw,saveTask,convert,remove};
}
