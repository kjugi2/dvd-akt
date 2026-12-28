import {SUPERADMIN_UID} from "../constants/superAdmin.js";
import {useEffect,useRef,useState} from "react";
import {useNavigate} from "react-router-dom";
import {signOut} from "firebase/auth";
import {auth} from "../lib/firebase";
import useActiveOrg from "../hooks/useActiveOrg";
import {activityTime,sessionActivityKey,idlePhase,remainingIdle,countdownLabel} from "../pages/sessionUtils";
import "./SessionTimeout.css";
import {terminalReturnPath} from "../pages/terminalUtils";

// Mounted outside the route shells: navigation and SuperAdmin workspace entry do not reset inactivity.
export default function SessionTimeout({children}){
  const {user}=useActiveOrg(),navigate=useNavigate();
  const key=sessionActivityKey(user),uid=user?.uid;
  const superAdmin=!!uid&&uid===SUPERADMIN_UID;
  const [notice,setNotice]=useState(null);
  const dialog=useRef(null),controls=useRef(null),navigateRef=useRef(navigate);
  navigateRef.current=navigate;
  useEffect(()=>{
    if(!key){setNotice(null);return;}
    let live=true,expired=false,signingOut=false;
    const read=()=>{try{return activityTime(localStorage.getItem(key),Date.now());}catch{return null;}};
    const save=time=>{try{localStorage.setItem(key,String(time));}catch{}};
    let last=read()??Date.now();
    save(last);
    const refresh=()=>{
      const remote=read();
      if(remote!==null&&remote>last)last=remote;
      return idlePhase(last,Date.now(),superAdmin);
    };
    const logout=async()=>{
      if(signingOut)return;
      expired=true;signingOut=true;
      if(live)setNotice({key,phase:"expired"});
      try{
        const from=terminalReturnPath(window.location.hash.slice(1));
        if(auth.currentUser?.uid===uid)await signOut(auth);
        if(live||!auth.currentUser)navigateRef.current("/prijava",{replace:true,state:{...(from?{from}:{}),message:"Automatski si odjavljen zbog neaktivnosti. Ponovno se prijavi."}});
      }catch{
        if(live)setNotice({key,phase:"expired",failed:true});
      }finally{signingOut=false;}
    };
    const check=()=>{
      if(!live||expired)return;
      const phase=refresh();
      if(phase==="expired"){void logout();return;}
      if(phase==="warning")setNotice({key,phase,remaining:remainingIdle(last,Date.now(),superAdmin)});
      else setNotice(prev=>prev?.key===key?null:prev);
    };
    const touch=(event,explicit=false)=>{
      if(!live||expired||event?.isTrusted===false)return;
      const phase=refresh();
      if(phase==="expired"){void logout();return;}
      // During the warning, only a deliberate click on Nastavi rad renews this tab.
      if(phase==="warning"&&!explicit){check();return;}
      const now=Date.now();
      if(!explicit&&now-last<1000)return;
      last=now;save(last);setNotice(null);
    };
    const activity=event=>touch(event);
    const storage=event=>{if(event.key===key)check();};
    controls.current={continue:()=>touch(null,true),logout};
    const activityEvents=["pointerdown","pointermove","keydown","wheel","touchstart"];
    activityEvents.forEach(name=>window.addEventListener(name,activity,{capture:true,passive:true}));
    window.addEventListener("storage",storage);
    window.addEventListener("focus",check);
    document.addEventListener("visibilitychange",check);
    const timer=setInterval(check,1000);
    check();
    return()=>{
      live=false;clearInterval(timer);controls.current=null;
      activityEvents.forEach(name=>window.removeEventListener(name,activity,true));
      window.removeEventListener("storage",storage);window.removeEventListener("focus",check);
      document.removeEventListener("visibilitychange",check);
    };
  },[key,uid,superAdmin]);
  const current=notice?.key===key?notice:null;
  useEffect(()=>{
    const node=dialog.current;
    if(current&&!node.open)node.showModal();
    else if(!current&&node.open)node.close();
  },[!!current]);
  return <>{children}<dialog ref={dialog} className="ft-session-dialog" aria-labelledby="ft-session-title" onCancel={e=>e.preventDefault()}>
    {current&&<><h2 id="ft-session-title">{current.phase==="expired"?"Sesija je istekla":"Automatska odjava"}</h2>
      <p>{current.phase==="expired"?(current.failed?"Odjava nije uspjela. Ponovi odjavu prije nastavka.":"Odjavljujemo te zbog neaktivnosti…"):"Zbog neaktivnosti bit ćeš odjavljen za "+countdownLabel(current.remaining)+"."}</p>
      {current.phase==="warning"&&<p>Nespremljene promjene mogu biti izgubljene.</p>}
      <div className="ft-session-actions">{current.phase==="warning"?<><button type="button" onClick={()=>controls.current?.logout()}>Odjavi me</button><button type="button" className="ft-session-primary" onClick={()=>controls.current?.continue()}>Nastavi rad</button></>:current.failed?<button type="button" className="ft-session-primary" onClick={()=>controls.current?.logout()}>Ponovi odjavu</button>:null}</div>
    </>}
  </dialog></>;
}
