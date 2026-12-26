import {initializeApp} from "firebase-admin/app";
import {getFirestore,FieldValue} from "firebase-admin/firestore";
import {onCall,HttpsError} from "firebase-functions/v2/https";
import {logger} from "firebase-functions";
import {executeOrgDeletion,DeletionError} from "./orgDeletion.js";

initializeApp();
// Must match firestore.rules (UID is a public account identifier, not a credential).
const SUPERADMIN_UID="fiQ0Iy6XszdCrRa2xCNYsWo9IfX2";
export const deleteFireTrackOrg=onCall({region:"europe-west1",timeoutSeconds:540,memory:"512MiB",maxInstances:1,concurrency:1},async request=>{
  try{
    return await executeOrgDeletion({
      db:getFirestore(),auth:request.auth,data:request.data,superUid:SUPERADMIN_UID,
      stamp:()=>FieldValue.serverTimestamp(),reportError:error=>logger.error("FireTrack org deletion interrupted",error),
    });
  }catch(error){
    if(error instanceof DeletionError)throw new HttpsError(error.code,error.message);
    logger.error("FireTrack org deletion unavailable",error);
    throw new HttpsError("internal","Brisanje nije pokrenuto ili nije završilo. Provjeri stanje u SuperAdmin panelu.");
  }
});

export {setFireTrackPushDevice,removeFireTrackPushDevice,testFireTrackPushDevice,notifyFireTrackTask,remindFireTrackDaily,notifyFireTrackAnnouncement,notifyFireTrackOperationalInbox} from "./pushNotifications.js";

export {routeFireTrackOperationalNotice,remindFireTrackOperationalDeadlines} from "./operationalNotifications.js";
