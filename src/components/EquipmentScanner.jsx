import {useEffect,useRef,useState} from "react";
import {BookModal} from "./BookUI";
import {parseEquipmentScan} from "../pages/equipmentDirectoryUtils";
export default function EquipmentScanner({orgId,close,onScan}){
 const video=useRef(null),canvas=useRef(null),stream=useRef(null),mounted=useRef(true),generation=useRef(0),frame=useRef(0),decoder=useRef(null),fileInput=useRef(null);
 const [camera,setCamera]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(""),[manual,setManual]=useState("");
 const stop=()=>{generation.current++;cancelAnimationFrame(frame.current);stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;if(video.current)video.current.srcObject=null;};
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;stop();};},[]);
 async function getDecoder(){if(!decoder.current)decoder.current=(await import("jsqr")).default;return decoder.current;}
 function read(source,width,height,decode){
  if(!width||!height)return null;
  const scale=Math.min(1,1000/Math.max(width,height)),c=canvas.current;
  c.width=Math.max(1,Math.round(width*scale));c.height=Math.max(1,Math.round(height*scale));
  const ctx=c.getContext("2d",{willReadFrequently:true});ctx.drawImage(source,0,0,c.width,c.height);
  const data=ctx.getImageData(0,0,c.width,c.height);
  return decode(data.data,data.width,data.height,{inversionAttempts:"attemptBoth"})?.data;
 }
 function accept(value){
  try{const target=parseEquipmentScan(value,orgId,window.location.origin);stop();onScan(target);return true;}
  catch(e){setError(e.message);stop();setCamera(false);return false;}
 }
 async function start(){
  stop();const token=generation.current;setError("");setBusy(true);
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error("Kamera nije dostupna. Otvori FireTrack preko HTTPS-a ili učitaj fotografiju QR koda.");
   const decode=await getDecoder();if(token!==generation.current)return;
   const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:720}},audio:false});
   if(!mounted.current||token!==generation.current){media.getTracks().forEach(t=>t.stop());return;}
   stream.current=media;video.current.srcObject=media;await video.current.play();
   if(token!==generation.current)return;
   setCamera(true);let last=0;
   const loop=time=>{
    if(token!==generation.current||!mounted.current)return;
    if(time-last>220&&video.current?.readyState>=2){last=time;try{const result=read(video.current,video.current.videoWidth,video.current.videoHeight,decode);if(result){accept(result);return;}}catch(e){setError("Kamera se ne može očitati. Pokušaj s fotografijom.");stop();setCamera(false);return;}}
    frame.current=requestAnimationFrame(loop);
   };frame.current=requestAnimationFrame(loop);
  }catch(e){if(token===generation.current){stop();setCamera(false);setError(e.name==="NotAllowedError"?"Dopusti pristup kameri u postavkama preglednika ili učitaj fotografiju.":e.message||"Kamera se ne može pokrenuti.");}}
  finally{if(mounted.current)setBusy(false);}
 }
 async function image(file){
  if(!file)return;stop();setCamera(false);setBusy(true);setError("");const token=generation.current;let url;
  try{
   if(file.size>20*1024*1024)throw Error("Odaberi fotografiju do 20 MB.");
   const decode=await getDecoder();url=URL.createObjectURL(file);
   const img=new Image();img.src=url;await img.decode();
   if(!mounted.current||token!==generation.current)return;
   const value=read(img,img.naturalWidth,img.naturalHeight,decode);
   if(!value)throw Error("QR kod nije pronađen. Fotografiraj ga izbliza, ravno i na dobrom svjetlu.");
   accept(value);
  }catch(e){if(mounted.current&&token===generation.current)setError(e.message);}
  finally{if(url)URL.revokeObjectURL(url);if(mounted.current)setBusy(false);if(fileInput.current)fileInput.current.value="";}
 }
 return <BookModal title="Skeniraj QR kod opreme" description="Usmjeri kameru prema FireTrack naljepnici." close={close} busy={false} error={error} submit={e=>{e.preventDefault();accept(manual);}} disableSave={!manual.trim()||busy} saveLabel="Pronađi oznaku">
  <div className="eq-scanner">
   <video ref={video} muted playsInline autoPlay className={camera?"eq-video":"eq-video eq-video-inactive"} aria-label="Prikaz kamere"/>
   <canvas ref={canvas} hidden/>
   <div className="fx-actions">{camera?<button type="button" className="bk-quiet" onClick={()=>{stop();setCamera(false);}}>Zaustavi kameru</button>:<button type="button" className="bk-primary" onClick={start} disabled={busy}>Pokreni kameru</button>}
   <label className="eq-file bk-quiet">Učitaj fotografiju<input ref={fileInput} type="file" accept="image/*" disabled={busy} onChange={e=>image(e.target.files?.[0])}/></label></div>
   <p className="fx-muted">Snimka se obrađuje na uređaju; ne šalje se na internet. Možeš upotrijebiti i običnu kameru mobitela za otvaranje QR poveznice.</p>
   <label className="bk-field"><span>Ručni unos oznake ili QR poveznice</span><input value={manual} onChange={e=>setManual(e.target.value)} placeholder="AG001" disabled={busy}/></label>
  </div>
 </BookModal>;
}
