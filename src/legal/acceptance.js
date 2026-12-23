import {doc,getDocFromServer,runTransaction,serverTimestamp} from "firebase/firestore";
import {LEGAL_VERSION} from "./documents.js";
export const receiptPath=(uid,version=LEGAL_VERSION)=>["legalAcceptances",uid,"versions",version];
export const canAccept=(terms,privacy)=>terms===true&&privacy===true;
export const validReceipt=(data,version=LEGAL_VERSION)=>data?.version===version&&data.termsAccepted===true&&data.privacyRead===true&&!!data.acceptedAt;
export async function readAcceptance(db,uid){
 if(!uid)return false;
 const snap=await getDocFromServer(doc(db,...receiptPath(uid)));
 return validReceipt(snap.data());
}
export async function recordAcceptance(db,uid,terms,privacy){
 if(!uid||!canAccept(terms,privacy))throw Error("Potrebno je potvrditi uvjete korištenja i upoznavanje s politikom privatnosti.");
 const ref=doc(db,...receiptPath(uid));
 await runTransaction(db,async tx=>{
  const existing=await tx.get(ref);
  if(existing.exists()){
   if(!validReceipt(existing.data()))throw Error("Zapis prihvaćanja nije valjan. Javi se administratoru.");
   return;
  }
  tx.set(ref,{version:LEGAL_VERSION,termsAccepted:true,privacyRead:true,acceptedAt:serverTimestamp()});
 });
}
