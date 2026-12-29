import {scopedRef} from "./orgQueries.js";
import {YOUTH_BACKUP_KEYS} from "../pages/orgMode.js";
import {SUPERADMIN_UID} from "../constants/superAdmin.js";
import * as firestore from "firebase/firestore";
import {auth,db} from "../lib/firebase";
import {readOrgIndex} from "./orgMemberships.js";
import {collectBackup} from "./backupData.js";
import {createBackupFile} from "./backupFiles.js";

export async function exportOrgBackup({orgId,user,selected,format,onProgress,assertActive,allowInactive=false}){
  const email=user?.email?.trim().toLowerCase();
  const checkSession=()=>{
    assertActive();
    if(!email||auth.currentUser?.uid!==user.uid)throw Error("Prijava je promijenjena. Ponovno otvori sigurnosne kopije.");
  };
  const requireAdmin=async()=>{
    checkSession();
    if(user.uid===SUPERADMIN_UID){
      const org=await firestore.getDocFromServer(firestore.doc(db,"orgs",orgId));
      if(!org.exists()||org.metadata.fromCache||org.metadata.hasPendingWrites||!((org.data().status??"active")==="active"||allowInactive&&org.data().status==="inactive"))throw Error("Društvo nije aktivno ili nije dostupno.");
      checkSession();return org.data().orgType;
    }
    const [index,member,org]=await Promise.all([
      readOrgIndex(db,email,orgId),
      firestore.getDocFromServer(firestore.doc(db,"orgs",orgId,"members",email)),
      firestore.getDocFromServer(firestore.doc(db,"orgs",orgId)),
    ]);
    const a=index,b=member.data();
    if([member,org].some(s=>s.metadata.fromCache||s.metadata.hasPendingWrites)||
      !org.exists()||(org.data().status&&org.data().status!=="active")||a?.orgId!==orgId||a?.role!=="admin"||a?.active!==true||b?.role!=="admin"||b?.active!==true)
      throw Error("Za izradu sigurnosne kopije potrebne su aktivne administratorske ovlasti.");
    checkSession();return org.data().orgType;
  };
  const type=await requireAdmin();
  if(type==="youth"&&selected.some(k=>!YOUTH_BACKUP_KEYS.includes(k)))throw Error("Odaberi samo evidencije podmlatka i mladeži.");
  const backup=await collectBackup({
    orgId,selected,types:firestore,onProgress,assertActive:checkSession,
    readOrg:path=>firestore.getDocFromServer(firestore.doc(db,path)),
    readCollection:path=>firestore.getDocsFromServer(scopedRef(firestore.collection(db,path),path.split("/").at(-1),type)),
  });
  const result=createBackupFile(backup,format);
  if(await requireAdmin()!==type)throw Error("Vrsta društva se promijenila. Ponovi izvoz.");
  return {file:result,documents:Object.values(backup.counts).reduce((a,b)=>a+b,0),name:backup.orgName};
}
export function downloadBackup(file){
  const url=URL.createObjectURL(new Blob([file.content],{type:file.type}));
  const link=document.createElement("a");
  try{
    link.href=url;link.download=file.name;document.body.appendChild(link);link.click();
  }finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
}
