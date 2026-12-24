import {collection,doc,runTransaction,serverTimestamp} from "firebase/firestore";
import {cleanProfileContact,changedProfileContact,profileContact,validAvatar} from "../pages/profileUtils.js";
export function avatarRef(db,session){
  if(session.isSuperAdmin)return doc(db,"superProfile",session.user.uid);
  return doc(db,"orgs",session.orgId,"profileAvatars",session.user.uid);
}
const stale=()=>Error("Podaci su se u međuvremenu promijenili. Otvori uređivanje ponovno.");
function receipt(db,session){
  return doc(collection(db,"orgs",session.orgId,"profileChanges"));
}
function notice(session,fields){
  return {actorUid:session.user.uid,actorEmail:session.user.email.trim().toLowerCase(),clanId:session.clanId||"",fields,at:serverTimestamp()};
}
export async function saveProfileContact(db,session,original,form){
  if(!session.active||session.loading||!session.user?.uid)throw Error("Prijava nije aktivna.");
  const changes=changedProfileContact(original,form);
  if(!Object.keys(changes).length)return false;
  if(session.isSuperAdmin){
    const ref=avatarRef(db,session);
    return runTransaction(db,async tx=>{
      const snap=await tx.get(ref),current=snap.data()||{};
      if(JSON.stringify(profileContact(current))!==JSON.stringify(profileContact(original)))throw stale();
      tx.set(ref,{...cleanProfileContact(form),photo:current.photo||"",updatedAt:serverTimestamp()});
      return true;
    });
  }
  if(!session.orgId||!session.clanId)throw Error("Račun nije povezan sa zapisom člana.");
  const ref=doc(db,"orgs",session.orgId,"clanovi",session.clanId),entry=receipt(db,session);
  return runTransaction(db,async tx=>{
    const current=await tx.get(ref);
    if(!current.exists()||JSON.stringify(profileContact(current.data()))!==JSON.stringify(profileContact(original)))throw stale();
    tx.update(ref,{...changes,profileChangeId:entry.id,updatedAt:serverTimestamp()});
    tx.set(entry,notice(session,Object.keys(changes)));
    return true;
  });
}
export async function saveProfilePhoto(db,session,photo,expected){
  if(!session.active||session.loading||!session.user?.uid||!validAvatar(photo))throw Error("Profilna fotografija nije valjana ili prijava nije aktivna.");
  const ref=avatarRef(db,session),entry=session.isSuperAdmin?null:receipt(db,session);
  return runTransaction(db,async tx=>{
    const snap=await tx.get(ref),current=snap.data()||{};
    if((current.photo||"")!==(expected||""))throw stale();
    if((current.photo||"")===photo)return false;
    if(session.isSuperAdmin)tx.set(ref,{...profileContact(current),photo,updatedAt:serverTimestamp()});
    else{
      tx.set(ref,{photo,profileChangeId:entry.id,updatedAt:serverTimestamp()});
      tx.set(entry,notice(session,["photo"]));
    }
    return true;
  });
}
// Small square JPEG, never store the original filename or EXIF metadata.
export async function prepareProfilePhoto(file){
  if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw Error("Odaberi JPG, PNG ili WebP fotografiju.");
  if(file.size>20*1024*1024)throw Error("Fotografija je veća od 20 MB.");
  const bitmap=await createImageBitmap(file);
  try{
    const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
    if(!ctx)throw Error("Obrada fotografije nije dostupna.");
    const edge=Math.min(bitmap.width,bitmap.height),x=(bitmap.width-edge)/2,y=(bitmap.height-edge)/2;
    for(const size of [384,256,192]){
      canvas.width=size;canvas.height=size;
      ctx.fillStyle="#fff";ctx.fillRect(0,0,size,size);
      ctx.drawImage(bitmap,x,y,edge,edge,0,0,size,size);
      for(const q of [.85,.7,.5]){
        const photo=canvas.toDataURL("image/jpeg",q);
        if(validAvatar(photo))return photo;
      }
    }
    throw Error("Fotografiju nije moguće smanjiti.");
  }finally{bitmap.close();}
}
