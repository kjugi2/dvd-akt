import {doc,getDocFromServer,runTransaction,serverTimestamp} from "firebase/firestore";
import {validatePhotos} from "./interventionPhotos.js";
export const reportSettingsRef=(db,orgId)=>{
  if(typeof orgId!=="string"||!orgId||orgId.includes("/"))throw Error("Društvo nije dostupno.");
  return doc(db,"orgs",orgId,"postavkeIzvjestaja","pdf");
};
export const validateReportLogo=logo=>logo==null?null:validatePhotos([logo])[0];
export async function loadReportSettings(db,orgId){
  const snap=await getDocFromServer(reportSettingsRef(db,orgId));
  if(!snap.exists())return {logo:null,updatedAt:null};
  return {logo:validateReportLogo(snap.data().logo),updatedAt:snap.data().updatedAt??null};
}
export function saveReportSettings(db,orgId,uid,logo,expected){
  const ref=reportSettingsRef(db,orgId),image=validateReportLogo(logo);
  return runTransaction(db,async tx=>{
    const snap=await tx.get(ref);
    const current=snap.exists()?snap.data().updatedAt??null:null;
    if(current===null?expected!==null:!expected||!current.isEqual(expected))throw Error("Postavke su izmijenjene. Osvježi prikaz prije spremanja.");
    tx.set(ref,{logo:image,updatedBy:uid,updatedAt:serverTimestamp()});
  });
}
