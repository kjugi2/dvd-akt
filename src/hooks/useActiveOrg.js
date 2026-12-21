import { createContext, createElement, useContext, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import { cleanPermissions } from "../pages/permissionsUtils";
const Context=createContext(null);
const empty={loading:true,user:null,orgId:null,orgName:null,role:null,active:false,fullName:null,permissions:{},error:null};

export function ActiveOrgProvider({children}){
  const [state,setState]=useState(empty);
  useEffect(()=>{
    let generation=0, stopIndex,stopMember,stopOrg;
    const stopChildren=()=>{stopMember?.();stopOrg?.();stopMember=stopOrg=undefined;};
    const stop=onAuthStateChanged(auth,u=>{
      const g=++generation;
      stopIndex?.();stopChildren();
      setState({...empty,user:u,loading:!!u});
      if(!u)return;
      if(u.uid===import.meta.env.VITE_SUPERADMIN_UID){setState({...empty,user:u,loading:false,role:"superadmin",active:true,fullName:u.displayName});return;}
      if(!u.email||!u.emailVerified){setState({...empty,user:u,loading:false,error:"Potvrdi svoju e-mail adresu."});return;}
      const email=u.email.trim().toLowerCase();
      let revision=0;
      const fail=()=>{if(g===generation)setState({...empty,user:u,loading:false,error:"Nemaš pristup (nisi dodan u sustav ili je pristup isključen)."});};
      stopIndex=onSnapshot(doc(db,"userIndex",email),{includeMetadataChanges:true},snap=>{
        if(g!==generation)return;
        // Ne dodjeljuj prava na temelju stare predmemorije niti lokalnih nepotvrđenih upisa.
        if(snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
        const rev=++revision;
        stopChildren();
        const index=snap.data();
        if(!index?.active||!index.orgId||!["admin","member"].includes(index.role)){fail();return;}
        setState({...empty,user:u});
        let member=null,org=null;
        const publish=()=>{
          if(g!==generation||rev!==revision||!member||!org)return;
          if(member.active!==true||member.role!==index.role||org.status&&org.status!=="active"){fail();return;}
          setState({...empty,loading:false,user:u,orgId:index.orgId,orgName:org.name||index.orgId,role:index.role,active:true,fullName:member.fullName||index.fullName||null,permissions:cleanPermissions(member.permissions)});
        };
        const childFail=()=>{if(g===generation&&rev===revision)fail();};
        stopMember=onSnapshot(doc(db,"orgs",index.orgId,"members",email),{includeMetadataChanges:true},s=>{
          if(g!==generation||rev!==revision)return;
          if(s.metadata.fromCache||s.metadata.hasPendingWrites)return;
          if(!s.exists()){childFail();return;}member=s.data();publish();
        },childFail);
        stopOrg=onSnapshot(doc(db,"orgs",index.orgId),{includeMetadataChanges:true},s=>{
          if(g!==generation||rev!==revision)return;
          if(s.metadata.fromCache||s.metadata.hasPendingWrites)return;
          if(!s.exists()){childFail();return;}org=s.data();publish();
        },childFail);
      },fail);
    });
    return()=>{generation++;stop();stopIndex?.();stopChildren();};
  },[]);
  return createElement(Context.Provider,{value:state},children);
}
export function useActiveOrg(){return useContext(Context)||empty;}
export default useActiveOrg;
