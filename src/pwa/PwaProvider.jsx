import {createContext,useContext,useEffect,useRef,useState} from "react";
import {onAuthStateChanged} from "firebase/auth";
import {auth} from "../lib/firebase";
import {installedMode,installHelp} from "./pwaUtils";
import "./Pwa.css";

const PwaContext=createContext(null);
let registrationPromise;
export function registerWorker(){
  if(!import.meta.env.PROD||!window.isSecureContext||!("serviceWorker" in navigator))return Promise.resolve(null);
  if(!registrationPromise){
    registrationPromise=navigator.serviceWorker.register("/sw.js",{scope:"/",updateViaCache:"none"}).catch(error=>{
      registrationPromise=null;console.warn("[FireTrack] PWA registration:",error?.message);return null;
    });
  }
  return registrationPromise;
}

export function PwaProvider({children}){
  const [prompt,setPrompt]=useState(null),[installed,setInstalled]=useState(()=>installedMode());
  const [online,setOnline]=useState(()=>navigator.onLine!==false);
  const [waiting,setWaiting]=useState(null),[updating,setUpdating]=useState(false);
  const [dismissedWorker,setDismissedWorker]=useState(null);
  const requested=useRef(false);
  // Postponing an update is temporary: the next sign-in can show it again.
  useEffect(()=>onAuthStateChanged(auth,user=>{if(user)setDismissedWorker(null);}),[]);
  useEffect(()=>{
    const capture=e=>{e.preventDefault();setPrompt(e);};
    const done=()=>{setInstalled(true);setPrompt(null);};
    const display=window.matchMedia("(display-mode: standalone)");
    const mode=()=>setInstalled(installedMode());
    const connection=()=>setOnline(navigator.onLine!==false);
    window.addEventListener("beforeinstallprompt",capture);window.addEventListener("appinstalled",done);
    window.addEventListener("online",connection);window.addEventListener("offline",connection);
    display.addEventListener?.("change",mode);
    return()=>{window.removeEventListener("beforeinstallprompt",capture);window.removeEventListener("appinstalled",done);window.removeEventListener("online",connection);window.removeEventListener("offline",connection);display.removeEventListener?.("change",mode);};
  },[]);
  useEffect(()=>{
    if(!import.meta.env.PROD||!("serviceWorker" in navigator))return;
    let live=true,reg,checkTimer;const clean=[];
    const controllerChanged=()=>{
      if(requested.current){requested.current=false;window.location.reload();}
      else if(live){setWaiting(null);setUpdating(false);}
    };
    navigator.serviceWorker.addEventListener("controllerchange",controllerChanged);
    const check=()=>{if(reg&&navigator.onLine!==false&&document.visibilityState==="visible")reg.update().catch(()=>{});};
    registerWorker().then(r=>{
      if(!live||!r)return;reg=r;
      const checkWaiting=()=>{if(live&&reg.waiting&&navigator.serviceWorker.controller)setWaiting(reg.waiting);};
      const found=()=>{
        const worker=reg.installing;
        if(!worker)return;
        const changed=()=>{if(worker.state==="installed")checkWaiting();};
        worker.addEventListener("statechange",changed);clean.push(()=>worker.removeEventListener("statechange",changed));changed();
      };
      reg.addEventListener("updatefound",found);clean.push(()=>reg.removeEventListener("updatefound",found));
      found();checkWaiting();check();
      checkTimer=window.setInterval(check,300000);
      document.addEventListener("visibilitychange",check);window.addEventListener("online",check);
      clean.push(()=>document.removeEventListener("visibilitychange",check),()=>window.removeEventListener("online",check));
    });
    return()=>{live=false;window.clearInterval(checkTimer);navigator.serviceWorker.removeEventListener("controllerchange",controllerChanged);clean.forEach(fn=>fn());};
  },[]);
  async function install(){
    if(!prompt)return false;
    const event=prompt;setPrompt(null);
    try{await event.prompt();const result=await event.userChoice;if(result?.outcome==="accepted"){setInstalled(true);return true;}}
    catch{}
    return false;
  }
  function update(){
    if(!waiting||updating||!online)return;
    if(!window.confirm("Prije ažuriranja spremi sve nespremljene promjene. Ažurirati FireTrack sada?"))return;
    requested.current=true;setUpdating(true);
    try{waiting.postMessage({type:"FT_ACTIVATE_UPDATE"});}
    catch{requested.current=false;setUpdating(false);}
  }
  const showUpdate=!!waiting && (updating || waiting!==dismissedWorker);
  return <PwaContext.Provider value={{installed,install,canPrompt:!!prompt}}>
    {children}
    {(!online||showUpdate)&&<aside className="ft-pwa-notice" aria-live="polite">
      {!online&&<div className="ft-pwa-offline"><strong>Nema internetske veze</strong><span>Pričekaj vezu prije unosa ili spremanja podataka.</span></div>}
      {showUpdate&&<div className="ft-pwa-update"><div className="ft-pwa-update-copy"><strong>Dostupna je nova verzija FireTracka</strong><span>Spremi promjene prije ažuriranja.</span></div><button type="button" onClick={update} disabled={updating||!online}>{updating?"Ažuriranje…":"Ažuriraj"}</button><button type="button" className="ft-pwa-dismiss" onClick={()=>setDismissedWorker(waiting)} disabled={updating} aria-label="Zatvori obavijest o ažuriranju do sljedeće prijave" title="Podsjeti pri sljedećoj prijavi"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>}
    </aside>}
  </PwaContext.Provider>;
}

export function PwaInstall(){
  const pwa=useContext(PwaContext),[help,setHelp]=useState(false),[busy,setBusy]=useState(false);
  if(!pwa||pwa.installed||!window.isSecureContext)return null;
  async function onInstall(){
    if(busy)return;
    if(!pwa.canPrompt){setHelp(v=>!v);return;}
    setBusy(true);try{const accepted=await pwa.install();setHelp(!accepted);}finally{setBusy(false);}
  }
  return <div className="ft-pwa-install">
    <button className="ft-pwa-install-button" type="button" onClick={onInstall} disabled={busy} aria-expanded={help}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="6" y="3" width="12" height="18" rx="2"/><path d="M12 7v7m-3-3 3 3 3-3M11 18h2"/></svg> Instaliraj FireTrack
    </button>
    {help&&<div className="ft-pwa-help" role="status">{installHelp(navigator)}<button type="button" onClick={()=>setHelp(false)} aria-label="Zatvori upute">×</button></div>}
  </div>;
}
