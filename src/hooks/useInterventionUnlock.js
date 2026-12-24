import {useEffect,useState} from "react";
import {doc,onSnapshot} from "firebase/firestore";
import {db} from "../lib/firebase";
import {mayUnlockIntervention} from "../pages/interventionLockUtils";

export default function useInterventionUnlock(session){
  const [linked,setLinked]=useState(null);
  const scope=session.orgId+":"+session.clanId+":"+session.user?.uid;
  useEffect(()=>{
    setLinked(null);
    if(!session.active||session.loading||!session.orgId||!session.clanId||session.role==="admin"||session.role==="superadmin")return;
    return onSnapshot(doc(db,"orgs",session.orgId,"clanovi",session.clanId),{includeMetadataChanges:true},snap=>{
      if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)setLinked(snap.exists()?{scope,member:{...snap.data(),id:snap.id}}:null);
    },()=>setLinked(null));
  },[scope,session.active,session.loading,session.role]);
  return mayUnlockIntervention(session,linked?.scope===scope?linked.member:null);
}
