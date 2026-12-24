import {useEffect,useState} from "react";
import {onSnapshot} from "firebase/firestore";
import {db} from "../lib/firebase";
import {avatarRef} from "../services/profile";
import {validAvatar} from "../pages/profileUtils";
export default function useProfilePhoto(session){
  const scope=session.active&&!session.loading&&session.user?.uid&&(session.isSuperAdmin||session.orgId)?(session.isSuperAdmin?"super":session.orgId)+":"+session.user.uid:null;
  const [state,setState]=useState({scope:null,status:"loading",data:null}),[revision,setRevision]=useState(0);
  const retry=()=>{setState({scope:null,status:"loading",data:null});setRevision(v=>v+1);};
  useEffect(()=>{
    if(!scope)return;
    let live=true;
    const stop=onSnapshot(avatarRef(db,session),{includeMetadataChanges:true},snap=>{
      if(!live||snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
      const data=snap.data()||{};
      setState({scope,status:"ready",data:{...data,photo:validAvatar(data.photo)?data.photo:""}});
    },()=>{if(live)setState({scope,status:"error",data:null});});
    return()=>{live=false;stop();};
  },[scope,revision]);
  return {...(scope&&state.scope===scope?state:{status:scope?"loading":"unavailable",data:null}),retry};
}
