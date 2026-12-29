// Server-only orchestration. Firestore Admin SDK, never a browser recursive delete.
export const LEASE_MS=11*60*1000; // exceeds the function's 540s maximum execution time
const CONFIRMATION="OBRIŠI";
export class DeletionError extends Error{
  constructor(code,message){super(message);this.code=code;}
}
const reject=(code,message)=>{throw new DeletionError(code,message);};
export function validateDeletionRequest(auth,data,superUid,now=Date.now()){
  if(!auth||auth.uid!==superUid)reject("permission-denied","Samo SuperAdmin smije trajno brisati društva.");
  const authTime=Number(auth.token?.auth_time)*1000;
  if(!Number.isFinite(authTime)||authTime>now+60000||now-authTime>10*60*1000)reject("failed-precondition","Radi sigurnosti odjavi se i ponovno prijavi prije trajnog brisanja (unutar 10 minuta).");
  const {orgId,orgName,confirmation,acknowledged}=data||{};
  if(typeof orgId!=="string"||!orgId.length||orgId.length>128||orgId.includes("/")||orgId==="."||orgId===".."||
     typeof orgName!=="string"||!orgName.trim()||orgName.length>500||confirmation!==CONFIRMATION||acknowledged!==true)
    reject("invalid-argument","Potvrdi točan naziv društva i sva upozorenja.");
  return {orgId,orgName};
}

// Lease + durable deletion job blocks writes/recreation and makes aborted recursive deletions retryable.
export async function executeOrgDeletion({db,auth,data,superUid,now=()=>Date.now(),stamp,reportError=()=>{}}){
  const {orgId,orgName}=validateDeletionRequest(auth,data,superUid,now());
  const org=db.collection("orgs").doc(orgId),job=db.collection("orgDeletionJobs").doc(orgId);
  const started=now();
  const attempt=await db.runTransaction(async tx=>{
    const [orgSnap,jobSnap]=await Promise.all([tx.get(org),tx.get(job)]);
    const old=jobSnap.exists?jobSnap.data():null;
    const orgData=orgSnap.exists?orgSnap.data():null;
    if(old?.state==="complete")reject("failed-precondition","Društvo je već obrisano.");
    if(old){
      if(old.orgName!==orgName||orgData&&orgData.name!==orgName)reject("failed-precondition","Naziv društva se promijenio.");
      if(orgData&&orgData.status!=="deleting")reject("failed-precondition","Društvo više nije zaključano za brisanje.");
      if(old.state==="running"&&old.leaseUntil>started)reject("aborted","Brisanje je već pokrenuto. Pričekaj završetak.");
      if(!["running","failed"].includes(old.state))reject("failed-precondition","Stanje brisanja nije prepoznato.");
    }else{
      if(!orgData||orgData.name!==orgName||orgData.status!=="inactive")reject("failed-precondition","Društvo mora biti deaktivirano, a naziv mora biti točan.");
      tx.update(org,{status:"deleting",deletionStartedAt:stamp()});
    }
    const nextAttempt=(old?.attempt||0)+1;
    tx.set(job,{orgName,state:"running",attempt:nextAttempt,leaseUntil:started+LEASE_MS,actorUid:auth.uid,updatedAt:stamp()});
    return nextAttempt;
  });
  const finish=async state=>db.runTransaction(async tx=>{
    const current=await tx.get(job);
    if(!current.exists||current.data().attempt!==attempt||current.data().state!=="running")reject("aborted","Stanje brisanja se promijenilo.");
    // Successful job retains only a minimal tombstone, preventing reuse of this DVD ID.
    tx.set(job,state==="complete"?{state,attempt,actorUid:auth.uid,completedAt:stamp()}:
      {orgName,state,attempt,actorUid:auth.uid,leaseUntil:0,updatedAt:stamp()});
  });
  try{
    // Global account index is outside the org tree. Delete exclusively matching records.
    for(;;){
      const page=await db.collection("userIndex").where("orgId","==",orgId).limit(200).get();
      if(page.empty)break;
      await db.runTransaction(async tx=>{
        const current=await Promise.all(page.docs.map(d=>tx.get(d.ref)));
        for(const snap of current)if(snap.exists&&snap.data().orgId===orgId)tx.delete(snap.ref);
      });
    }
    // Each scoped grant mirrors a member of this org. Never remove other DVD grants
    // under the same email. The parent stays locked throughout deletion.
    const members=await org.collection("members").get();
    for(let i=0;i<members.docs.length;i+=200){
      const batch=db.batch();
      for(const member of members.docs.slice(i,i+200))
        batch.delete(db.collection("userIndex").doc(member.id).collection("orgMemberships").doc(orgId));
      await batch.commit();
    }
    // Admin SDK traverses all descendants, including unknown subcollections and orphaned paths.
    await db.recursiveDelete(org);
    if((await org.get()).exists)throw Error("Dokument društva još postoji.");
    if(!(await db.collection("userIndex").where("orgId","==",orgId).limit(1).get()).empty)throw Error("Korisnički indeks nije očišćen.");
    await finish("complete");
    return {deleted:true,orgId};
  }catch(error){
    reportError(error);
    try{await finish("failed");}catch(writeError){reportError(writeError);}
    reject("internal","Brisanje nije potpuno završeno. Društvo je zaključano; ponovi brisanje iz SuperAdmin panela.");
  }
}
