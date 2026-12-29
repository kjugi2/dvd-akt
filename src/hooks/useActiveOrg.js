import {orgType} from "../pages/orgMode.js";
import {SUPERADMIN_UID} from "../constants/superAdmin.js";
import {createContext,createElement,useContext,useEffect,useRef,useState} from "react";
import {matchPath,useLocation} from "react-router-dom";
import {scopedSuperSession} from "../pages/superAdminSession";
import {recordFirstLogin,recordWorkspaceEntry} from "../services/accountAccess";
import {onAuthStateChanged} from "firebase/auth";
import {collection,doc,onSnapshot,serverTimestamp,setDoc} from "firebase/firestore";
import {auth,db} from "../lib/firebase";
import {cleanPermissions} from "../pages/permissionsUtils";
import {membershipIndexes,confirmedMembership,preferredMembership,activeMembership} from "../services/orgMemberships";

const Context=createContext(null);
const empty={isSuperAdmin:false,loading:true,user:null,orgId:null,orgName:null,role:null,active:false,fullName:null,clanId:null,permissions:{},error:null,memberships:[],primaryOrgId:null,savedPrimaryOrgId:null,needsChoice:false};
const server=s=>!s.metadata.fromCache&&!s.metadata.hasPendingWrites;
const memberError="Nemaš pristup aktivnom DVD-u. Javi se administratoru.";

export function ActiveOrgProvider({children}){
  const [state,setState]=useState(empty),[scope,setScope]=useState(null),[selected,setSelected]=useState(null);
  const {pathname}=useLocation();
  const routeOrgId=matchPath("/app/:orgId/*",pathname)?.params.orgId;
  const requestedOrgId=state.role==="superadmin"?routeOrgId:null;
  const attempted=useRef(new Set());
  useEffect(()=>{
    let generation=0,stops=[],entries=new Map();
    const clean=()=>{stops.forEach(stop=>stop());stops=[];for(const e of entries.values())e.stops.forEach(stop=>stop());entries.clear();};
    const stop=onAuthStateChanged(auth,u=>{
      const g=++generation;clean();attempted.current.clear();setSelected(null);
      setState({...empty,user:u,loading:!!u});
      if(!u)return;
      if(u.uid===SUPERADMIN_UID){setState({...empty,user:u,loading:false,role:"superadmin",isSuperAdmin:true,active:true,fullName:u.displayName});return;}
      if(!u.email||!u.emailVerified){setState({...empty,user:u,loading:false,error:"Potvrdi svoju e-mail adresu."});return;}
      const email=u.email.trim().toLowerCase();
      let legacyReady=false,scopedReady=false,prefReady=false,legacy=null,scoped=[],preferred=null,failed=false;
      const live=()=>g===generation&&!failed;
      const fail=()=>{if(g===generation){failed=true;clean();setState({...empty,user:u,loading:false,error:"Pristup društvima nije moguće provjeriti. Osvježi aplikaciju."});}};
      const publish=()=>{
        if(!live()||!legacyReady||!scopedReady||!prefReady)return;
        const loading=[...entries.values()].some(e=>!e.readyMember||!e.readyOrg);
        const memberships=[...entries.values()].filter(e=>e.readyMember&&e.readyOrg&&confirmedMembership(e.index,e.member,e.org)).map(e=>({
          orgId:e.index.orgId,orgName:e.org.name||e.index.orgId,orgType:orgType(e.org.orgType),role:e.index.role,
          fullName:e.member.fullName||e.index.fullName||null,clanId:e.member.clanId||null,
          permissions:cleanPermissions(e.member.permissions),firstLoginAt:e.member.firstLoginAt||null
        }));
        const primaryOrgId=preferredMembership(memberships,preferred,legacy?.orgId);
        setState({...empty,user:u,loading,memberships,primaryOrgId,savedPrimaryOrgId:preferred,error:!loading&&!memberships.length?memberError:null});
      };
      const reconcile=()=>{
        if(!live()||!legacyReady||!scopedReady)return;
        const indexes=membershipIndexes(legacy,scoped),ids=new Set(indexes.map(i=>i.orgId));
        for(const [id,e] of entries)if(!ids.has(id)){e.stops.forEach(stop=>stop());entries.delete(id);}
        for(const index of indexes){
          const id=index.orgId,old=entries.get(id);
          if(old&&old.index.role===index.role&&old.index.fullName===index.fullName){old.index=index;continue;}
          old?.stops.forEach(stop=>stop());
          const e={index,member:null,org:null,readyMember:false,readyOrg:false,stops:[]};
          entries.set(id,e);
          const valid=()=>live()&&entries.get(id)===e;
          e.stops.push(onSnapshot(doc(db,"orgs",id,"members",email),{includeMetadataChanges:true},snap=>{
            if(valid()&&server(snap)){e.member=snap.data()||null;e.readyMember=true;publish();}
          },()=>{if(valid()){e.member=null;e.readyMember=true;publish();}}));
          e.stops.push(onSnapshot(doc(db,"orgs",id),{includeMetadataChanges:true},snap=>{
            if(valid()&&server(snap)){e.org=snap.data()||null;e.readyOrg=true;publish();}
          },()=>{if(valid()){e.org=null;e.readyOrg=true;publish();}}));
        }
        publish();
      };
      stops.push(onSnapshot(doc(db,"userIndex",email),{includeMetadataChanges:true},snap=>{
        if(live()&&server(snap)){legacy=snap.data()||null;legacyReady=true;reconcile();}
      },fail));
      stops.push(onSnapshot(collection(db,"userIndex",email,"orgMemberships"),{includeMetadataChanges:true},snap=>{
        if(live()&&server(snap)){scoped=snap.docs.map(d=>({id:d.id,data:d.data()}));scopedReady=true;reconcile();}
      },fail));
      stops.push(onSnapshot(doc(db,"accountOrgPreferences",u.uid),{includeMetadataChanges:true},snap=>{
        if(live()&&server(snap)){preferred=snap.data()?.primaryOrgId||null;prefReady=true;publish();}
      },()=>{if(live()){prefReady=true;publish();}}));
    });
    return()=>{generation++;stop();clean();};
  },[]);
  const chooser=pathname==="/odabir-drustva";
  const chosen=state.loading||state.isSuperAdmin?null:activeMembership(state.memberships,{requested:routeOrgId,selected:selected&&selected.uid===state.user?.uid?selected.orgId:null,chooser});
  useEffect(()=>{
    if(!chosen||!state.user?.uid)return;
    const uid=state.user.uid,id=chosen.orgId;
    setSelected(prev=>prev?.uid===uid&&prev.orgId===id?prev:{uid,orgId:id});
    const key=uid+":"+id;
    if(!chosen.firstLoginAt&&!attempted.current.has(key)){
      attempted.current.add(key);
      void recordFirstLogin(db,id,state.user.email.trim().toLowerCase()).catch(()=>attempted.current.delete(key));
    }
  },[chosen?.orgId,chosen?.firstLoginAt,state.user?.uid]);
  useEffect(()=>{
    if(!requestedOrgId||!state.user?.uid||state.role!=="superadmin")return;
    const uid=state.user.uid;let live=true,logged=false;
    const stop=onSnapshot(doc(db,"orgs",requestedOrgId),{includeMetadataChanges:true},snap=>{
      if(!live||!server(snap))return;
      const org=snap.exists()?snap.data():null;
      setScope({orgId:requestedOrgId,uid,ready:true,org});
      if(org&&(org.status??"active")==="active"&&!logged){
        logged=true;void recordWorkspaceEntry(db,requestedOrgId,{uid,email:state.user.email,isSuperAdmin:true}).catch(error=>console.warn("[FireTrack] Zapis ulaska nije spremljen",error?.code));
      }
    },()=>{if(live)setScope({orgId:requestedOrgId,uid,ready:true,org:null,error:"Društvo nije dostupno."});});
    return()=>{live=false;stop();setScope(null);};
  },[requestedOrgId,state.user?.uid,state.role]);
  const choosePrimary=async id=>{
    if(!state.user?.uid||auth.currentUser?.uid!==state.user.uid||!state.memberships.some(m=>m.orgId===id))throw Error("Društvo nije dostupno.");
    await setDoc(doc(db,"accountOrgPreferences",state.user.uid),{primaryOrgId:id,updatedAt:serverTimestamp()});
  };
  const effective=state.isSuperAdmin?scopedSuperSession(state,requestedOrgId,scope):
    {...state,...(chosen||{}),active:!!chosen,needsChoice:!state.loading&&!chosen&&state.memberships.length>0,choosePrimary};
  return createElement(Context.Provider,{value:effective},children);
}
export function useActiveOrg(){return useContext(Context)||empty;}
export default useActiveOrg;
