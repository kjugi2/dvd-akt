import {createContext,useContext,useEffect,useState} from "react";
import {collection,onSnapshot,query,orderBy,limit} from "firebase/firestore";
import {Link} from "react-router-dom";
import useActiveOrg from "../hooks/useActiveOrg";
import useBookData from "../hooks/useBookData";
import {db} from "../lib/firebase";
import {MODULES,mayView} from "../pages/permissionsUtils";
import {COMM_COLLECTIONS,makeNotices,boardRows} from "../pages/communicationUtils";
import {markNoticesRead} from "../services/communication";
import {Panel} from "./InsightUI";
import FireTrackIcon from "./FireTrackIcon";
import "../pages/Communication.css";

const Context=createContext({rows:[],board:[],boardReady:false,unread:0,ready:false,error:"",mark:async()=>{}});
export function useCommunication(){return useContext(Context);}
export function CommunicationProvider({children}){
  const session=useActiveOrg(),scope=session.active&&!session.loading&&session.orgId&&session.user?.uid?session.orgId+":"+session.user.uid:null;
  const {data,readyBy,error}=useBookData(scope?session.orgId:null,COMM_COLLECTIONS);
  const [receipts,setReceipts]=useState({scope:null,ids:new Set(),ready:false,error:""});
  const [inbox,setInbox]=useState({scope:null,rows:[],ready:false,error:""});
  const [now,setNow]=useState(()=>new Date());
  useEffect(()=>{
    const timer=setInterval(()=>setNow(new Date()),60000);
    return()=>clearInterval(timer);
  },[]);
  useEffect(()=>{
    if(!scope)return;
    let live=true;
    const stop=onSnapshot(collection(db,"orgs",session.orgId,"noticeState",session.user.uid,"read"),{includeMetadataChanges:true},snap=>{
      if(live&&!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)setReceipts({scope,ids:new Set(snap.docs.map(d=>d.id)),ready:true,error:""});
    },()=>{if(live)setReceipts({scope,ids:new Set(),ready:false,error:"Status pročitanih obavijesti nije dostupan."});});
    return()=>{live=false;stop();};
  },[scope]);
  const email=session.user?.email?.trim().toLowerCase();
  const inboxScope=scope&&!session.isSuperAdmin&&email?scope+":"+email:null;
  useEffect(()=>{
    if(!inboxScope)return;
    let live=true;
    const source=query(collection(db,"orgs",session.orgId,"operationalInbox",email,"items"),orderBy("at","desc"),limit(100));
    const stop=onSnapshot(source,{includeMetadataChanges:true},snap=>{
      if(live&&!snap.metadata.fromCache)setInbox({scope:inboxScope,rows:snap.docs.map(d=>({...d.data(),id:d.id})),ready:true,error:""});
    },()=>{if(live)setInbox({scope:inboxScope,rows:[],ready:false,error:"Operativne obavijesti nisu dostupne."});});
    return()=>{live=false;stop();};
  },[inboxScope]);
  const inboxCurrent=inboxScope&&inbox.scope===inboxScope?inbox:{rows:[],ready:!inboxScope,error:""};
  const operational=inboxCurrent.rows.filter(r=>session.orgType!=="youth"||["events","calendar","members","profile","board","reports"].includes(r.category)).map(r=>{
    const path=MODULES.find(([id])=>id===r.module)?.[2];
    const canOpen=!!path&&mayView(session,r.module);
    return {key:"operational:"+r.id,kind:"operational",title:r.title,detail:canOpen?"Otvori evidenciju.":"Obavijest za tvoju ulogu.",to:"/app/"+session.orgId+(canOpen?path:"/obavijesti"),icon:"bell",important:["equipmentFault","vehicleFault"].includes(r.category),at:r.at?.toMillis?.()||0};
  });
  const current=receipts.scope===scope?receipts:{ids:new Set(),ready:false,error:""};
  const rows=scope?[...operational,...makeNotices(session,data,readyBy,now)].sort((a,b)=>Number(b.important)-Number(a.important)||b.at-a.at).map(r=>({...r,read:current.ids.has(r.key)})):[];
  const mark=async keys=>{if(!scope||!current.ready)throw Error("Obavijesti se još učitavaju.");const visible=new Set(rows.map(r=>r.key));await markNoticesRead(db,session,keys.filter(k=>visible.has(k)));};
  const sourceReady=COMM_COLLECTIONS.filter(k=>mayView(session,k)).every(k=>readyBy[k])&&inboxCurrent.ready;
  return <Context.Provider value={{rows,mark,board:scope&&mayView(session,"oglasnaPloca")?boardRows(data.oglasnaPloca):[],boardReady:!!scope&&readyBy.oglasnaPloca,unread:rows.filter(r=>!r.read).length,ready:current.ready,sourceReady,error:[error,current.error,inboxCurrent.error].filter(Boolean).join(" • ")}}>{children}</Context.Provider>;
}
export function NotificationBell(){
  const session=useActiveOrg(),{unread,ready,sourceReady}=useCommunication();
  if(!session.active||session.loading||!session.orgId)return null;
  const count=ready?unread:null;
  return <Link className="fc-bell" to={"/app/"+session.orgId+"/obavijesti"} aria-label={count===null?"Centar obavijesti":count+" nepročitanih obavijesti"+(sourceReady?"":" (dio podataka se učitava)")} title={sourceReady?"Centar obavijesti":"Centar obavijesti – učitavanje podataka"}><FireTrackIcon name="bell" size={20}/>{count>0&&<span>{count>99?"99+":count}</span>}</Link>;
}
export function BoardHighlights(){
  const session=useActiveOrg(),{board,boardReady,rows,ready,unread}=useCommunication();
  if(!session.active||!session.orgId)return null;
  const base="/app/"+session.orgId,showBoard=mayView(session,"oglasnaPloca")&&boardReady&&board.length>0;
  if(!showBoard&&!unread)return null;
  return <div className="ft-insights fc-home"><Panel title={showBoard?"Oglasna ploča":"Nove obavijesti"} action={<Link to={base+"/obavijesti"}>Centar obavijesti{ready&&unread>0?" ("+unread+")":""} →</Link>}>
    {showBoard?board.slice(0,2).map(r=><Link className="fc-home-row" key={r.id} to={base+"/oglasna-ploca?objava="+encodeURIComponent(r.id)}><FireTrackIcon name={r.priority==="important"?"warning":"megaphone"}/><div><strong>{r.title}</strong><small>{r.body}</small></div><FireTrackIcon name="chevron"/></Link>):rows.filter(r=>!r.read).slice(0,2).map(r=><Link className="fc-home-row" key={r.key} to={base+"/obavijesti"}><FireTrackIcon name={r.icon}/><div><strong>{r.title}</strong><small>{r.detail}</small></div><FireTrackIcon name="chevron"/></Link>)}
  </Panel></div>;
}
