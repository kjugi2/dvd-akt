import {activeInventoryRows} from "../pages/inventoryRemoval.js";
import {scopedCollection} from "../services/orgQueries.js";
import {useEffect,useState} from "react";
import {onSnapshot} from "firebase/firestore";
import {db} from "../lib/firebase";
import {useActiveOrg} from "./useActiveOrg";
import {mayView} from "../pages/permissionsUtils";

export default function useBookData(orgId,names){
  const session=useActiveOrg();
  const allowed=names.filter(name=>mayView(session,name));
  const key=allowed.join("|"),scope=orgId+":"+key+":"+session.user?.uid+":"+session.orgType;
  const [state,setState]=useState({scope:"",rows:{}});
  useEffect(()=>{
    if(!orgId||!key)return;
    let active=true;
    setState({scope,rows:{}});
    const stops=key.split("|").map(name=>onSnapshot(scopedCollection(db,orgId,name,session.orgType),{includeMetadataChanges:true},snap=>{
      if(active&&!snap.metadata.fromCache)setState(prev=>({scope,rows:{...(prev.scope===scope?prev.rows:{}),[name]:{rows:(name==="inventar"?activeInventoryRows:rows=>rows)(snap.docs.map(d=>({...d.data(),id:d.id}))),ready:true,error:""}}}));
    },()=>{
      if(active)setState(prev=>({scope,rows:{...(prev.scope===scope?prev.rows:{}),[name]:{rows:[],ready:false,error:"Podaci nisu dostupni: "+name}}}));
    }));
    return()=>{active=false;stops.forEach(stop=>stop());};
  },[scope,key,orgId]);
  const current=state.scope===scope?state.rows:{};
  return {data:Object.fromEntries(names.map(name=>[name,allowed.includes(name)?current[name]?.rows||[]:[]])),readyBy:Object.fromEntries(names.map(name=>[name,allowed.includes(name)&&!!current[name]?.ready])),ready:names.every(name=>allowed.includes(name)&&current[name]?.ready),error:names.map(name=>current[name]?.error).filter(Boolean).join(" • ")};
}
