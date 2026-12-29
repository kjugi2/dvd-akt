import {useEffect,useState} from "react";
import {useActiveOrg} from "../hooks/useActiveOrg";
import {isAppleMobile,installedMode} from "./pwaUtils";
import {categories,configured,savedPush,enablePush,disablePush,testPush,foregroundPush} from "./pushClient";
import FireTrackIcon from "../components/FireTrackIcon";

export function PushSession(){
  const session=useActiveOrg(),uid=session.user?.uid;
  useEffect(()=>{
    if(!configured||!uid||!session.active||session.isSuperAdmin||session.loading)return;
    let live=true,stop;
    const listen=()=>{stop?.();stop=undefined;if(!savedPush(uid))return;foregroundPush(uid,session.orgId).then(fn=>{if(live)stop=fn;else fn();}).catch(()=>{});};
    listen();window.addEventListener("ft-push-changed",listen);
    const prefs=savedPush(uid);
    if(prefs)void enablePush(uid,prefs,{orgId:session.orgId,isCurrent:()=>live}).catch(()=>{});
    return()=>{live=false;stop?.();window.removeEventListener("ft-push-changed",listen);};
  },[uid,session.active,session.loading,session.isSuperAdmin,session.orgId]);
  return null;
}
export default function PushSettings(){
  const session=useActiveOrg(),uid=session.user?.uid;
  const [active,setActive]=useState(false),[prefs,setPrefs]=useState({tasks:true,calendar:true,deadlines:true,announcements:true,operational:true});
  const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState(false);
  useEffect(()=>{const stored=savedPush(uid);setActive(!!stored);setPrefs(stored||{tasks:true,calendar:true,deadlines:true,announcements:true,operational:true});},[uid]);
  if(!uid||!session.active||session.isSuperAdmin)return null;
  const iosInstall=isAppleMobile(navigator)&&!installedMode();
  const unsupported=!("Notification" in window)||!("serviceWorker" in navigator);
  async function run(action){
    setBusy(true);setError(false);setMessage("");
    try{await action();}
    catch(e){setError(true);setMessage(e.message||"Radnja nije uspjela.");}
    finally{setBusy(false);}
  }
  return <details className="ft-push-settings"><summary><FireTrackIcon name="bell" size={18}/><strong>Obavijesti na uređaju</strong><small>{active?"Uključene":"Isključene"}</small></summary>
    <div className="ft-push-body"><p>Odaberi što želiš primati i kada je FireTrack zatvoren. Sadržaj evidencija nije vidljiv na zaključanom zaslonu.</p>{session.memberships?.length>1&&<p>Push obavijesti na ovom uređaju prate posljednje odabrano društvo. U Centru obavijesti vidiš obavijesti svakog društva zasebno.</p>}
    {!configured?<p>Obavijesti još nisu konfigurirane na poslužitelju.</p>:iosInstall?<p>Na iPhoneu prvo dodaj FireTrack na početni zaslon i otvori instaliranu aplikaciju.</p>:unsupported?<p>Ovaj preglednik ne podržava obavijesti.</p>:<>
      {Object.entries(categories).map(([key,label])=><label key={key}><input type="checkbox" checked={!!prefs[key]} disabled={busy} onChange={e=>setPrefs(p=>({...p,[key]:e.target.checked}))}/>{label}</label>)}
      <div className="ft-push-actions"><button type="button" className="fi-btn fi-primary" disabled={busy||!Object.values(prefs).some(Boolean)} onClick={()=>run(async()=>{await enablePush(uid,prefs,{ask:true,orgId:session.orgId});setActive(true);setMessage("Obavijesti su spremljene.");})}>{active?"Spremi postavke":"Uključi obavijesti"}</button>
      {active&&<><button type="button" className="fi-btn" disabled={busy} onClick={()=>run(async()=>{await testPush(uid,session.orgId);setMessage("Testna obavijest poslana.");})}>Pošalji test</button><button type="button" className="fi-btn" disabled={busy} onClick={()=>run(async()=>{await disablePush(uid);setActive(false);setMessage("Obavijesti su isključene.");})}>Isključi</button></>}</div>
    </>}
    {message&&<p role="status" className={error?"ft-push-error":""}>{message}</p>}</div>
  </details>;
}
