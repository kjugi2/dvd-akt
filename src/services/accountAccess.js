import { SITE_ORIGIN, PROJECT_ID, LEGACY_ORIGIN } from "../constants/site.js";
import {addDoc,collection,doc,runTransaction,serverTimestamp} from "firebase/firestore";
import {withRequiredViews} from "../pages/permissionsUtils.js";
export const normalizedEmail=value=>String(value??"").trim().toLowerCase();
export const validEmail=email=>/^\S+@\S+\.\S+$/.test(email)&&!email.includes("/");
const timestampKey=v=>v?.seconds!=null?v.seconds+":"+v.nanoseconds:String(v??"");
export const accountStatus=account=>!account?"Bez pristupa":account.active!==true?"Pristup isključen":account.firstLoginAt?"Aktivan pristup":"Prva prijava nije zabilježena";
export function accountForPerson(person,accounts){
  const linked=accounts.find(a=>a.clanId===person.id);
  if(linked)return linked;
  const email=normalizedEmail(person.email);
  return email?accounts.find(a=>a.id===email&&!a.clanId)||null:null;
}
export function inviteLink(origin,projectId){
  let url=new URL(origin);
  if(projectId===PROJECT_ID||url.origin===LEGACY_ORIGIN)url=new URL(SITE_ORIGIN);
  if(projectId&&(["localhost","127.0.0.1","[::1]"].includes(url.hostname)||url.hostname.startsWith(projectId+"--")))url=new URL("https://"+projectId+".web.app/");
  url.search="";url.hash="/registracija";return url.toString();
}
function auditFields(actor,action,accountEmail,previousEmail=""){
  return {actorUid:actor.uid,actorEmail:normalizedEmail(actor.email),actorRole:actor.isSuperAdmin?"superadmin":"admin",action,accountEmail,previousEmail,at:serverTimestamp()};
}
export async function recordWorkspaceEntry(db,orgId,actor){
  await addDoc(collection(db,"orgs",orgId,"accountAudit"),auditFields(actor,"workspaceEntry",""));
}
// Authorization belongs to Firestore rules, not to the supplied UI actor.
export async function saveAccountAccess(db,{orgId,actor,form,original=null,bootstrap=false,orgType}){
  const email=normalizedEmail(form.email),own=normalizedEmail(actor.email),previousEmail=original?.id||"";
  const fullName=String(form.fullName||"").trim(),clanId=String(form.clanId||"");
  if(!orgId||!actor.uid||!validEmail(email)||email===own||!fullName)throw Error("Provjeri ime i e-mail druge osobe.");
  if(previousEmail===own)throw Error("Ne možeš mijenjati vlastite ovlasti.");
  if(!["member","admin"].includes(form.role))throw Error("Neispravna vrsta računa.");
  if(!original&&!clanId&&!(actor.isSuperAdmin&&bootstrap&&form.role==="admin"))throw Error("Odaberi člana iz evidencije.");
  const changingEmail=!!original&&email!==previousEmail;
  if(changingEmail&&!actor.isSuperAdmin)throw Error("Promjenu e-maila pristupa obavlja SuperAdmin.");
  if(changingEmail&&!clanId&&form.role!=="admin")throw Error("Prvo poveži račun s članom iz evidencije.");
  const memberRef=doc(db,"orgs",orgId,"members",email),indexRef=doc(db,"userIndex",email,"orgMemberships",orgId);
  const oldMember=original?doc(db,"orgs",orgId,"members",previousEmail):null;
  const auditRef=doc(collection(db,"orgs",orgId,"accountAudit"));
  const common={email,fullName,role:form.role,active:form.active===true};
  const permissions=form.role==="admin"?{}:withRequiredViews(form.permissions,orgType);
  await runTransaction(db,async tx=>{
    const current=await tx.get(oldMember||memberRef);
    let oldScoped=null,oldLegacy=null;
    if(original){
      if(!current.exists()||timestampKey(current.data().updatedAt)!==timestampKey(original.updatedAt))throw Error("Podaci pristupa su promijenjeni. Ponovno otvori korisnika.");
      if(changingEmail){
        const [target,targetIndex,targetLegacy,previousScoped,previousLegacy]=await Promise.all([
          tx.get(memberRef),tx.get(indexRef),tx.get(doc(db,"userIndex",email)),
          tx.get(doc(db,"userIndex",previousEmail,"orgMemberships",orgId)),tx.get(doc(db,"userIndex",previousEmail))
        ]);
        if(target.exists()||targetIndex.exists()||targetLegacy.data()?.orgId===orgId)throw Error("E-mail već ima dodijeljen pristup ovom društvu.");
        oldScoped=previousScoped.exists()?previousScoped.ref:null;
        oldLegacy=previousLegacy.data()?.orgId===orgId?previousLegacy.ref:null;
        if(!oldScoped&&!oldLegacy)throw Error("Stari račun nije ispravno povezan s ovim društvom.");
      }
    }else{
      if(current.exists())throw Error("Korisnik već postoji. Otvori ga za uređivanje.");
      // An existing grant in another DVD is deliberately independent.
    }
    const fields={...common,permissions,...(clanId?{clanId}:{}),updatedAt:serverTimestamp()};
    if(original&&!changingEmail){
      tx.update(memberRef,fields);
      tx.set(indexRef,{...common,orgId,updatedAt:serverTimestamp()});
    }else{
      tx.set(memberRef,{...fields,createdAt:serverTimestamp()});
      tx.set(indexRef,{...common,orgId,updatedAt:serverTimestamp()});
      if(changingEmail){
        tx.delete(oldMember);
        if(oldScoped)tx.delete(oldScoped);
        if(oldLegacy)tx.delete(oldLegacy);
      }
    }
    tx.set(auditRef,auditFields(actor,changingEmail?"emailChanged":original?"accessChanged":"accessGranted",email,changingEmail?previousEmail:""));
  });
}
export async function recordFirstLogin(db,orgId,email){
  const ref=doc(db,"orgs",orgId,"members",normalizedEmail(email));
  await runTransaction(db,async tx=>{
    const snap=await tx.get(ref);
    if(snap.exists()&&!snap.data().firstLoginAt)tx.update(ref,{firstLoginAt:serverTimestamp()});
  });
}
