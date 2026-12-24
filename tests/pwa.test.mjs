import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {isAppleMobile,installedMode,installHelp} from "../src/pwa/pwaUtils.js";

test("Instalacija na iOS, Android i računalu, prepoznavanje već instalirane aplikacije",()=>{
 assert.equal(isAppleMobile({userAgent:"iPhone"}),true);
 assert.equal(isAppleMobile({platform:"MacIntel",maxTouchPoints:5}),true);
 assert.equal(isAppleMobile({userAgent:"Android"}),false);
 assert.equal(installedMode({standalone:true},()=>({matches:false})),true);
 assert.equal(installedMode({},()=>({matches:true})),true);
 assert.equal(installedMode({},()=>({matches:false})),false);
 assert.match(installHelp({userAgent:"iPad"}),/Dodaj na početni zaslon/);
 assert.match(installHelp({userAgent:"Android"}),/Chrome/);
 assert.match(installHelp({userAgent:"Windows"}),/Edge/);
});

test("Manifest, PNG dimenzije i iOS ikona, ponovno provjeravanje service workera",()=>{
 const manifest=JSON.parse(readFileSync("public/manifest.webmanifest","utf8"));
 assert.equal(manifest.display,"standalone");assert.equal(manifest.id,"/");assert.equal(manifest.scope,"/");assert.equal(manifest.start_url,"/");
 for(const [name,size] of [["firetrack-192.png",192],["firetrack-512.png",512],["firetrack-maskable-512.png",512],["firetrack-180.png",180]]){
  const png=readFileSync("public/icons/"+name);
  assert.equal(png.subarray(1,4).toString(),"PNG");assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);
 }
 assert.ok(manifest.icons.some(i=>i.purpose==="maskable"&&i.sizes==="512x512"));
 assert.match(readFileSync("index.html","utf8"),/apple-touch-icon.*firetrack-180.png/);
 const hosting=JSON.parse(readFileSync("firebase.json","utf8")).hosting;
 assert.ok(hosting.headers.some(r=>r.source==="/sw.js"&&r.headers.some(h=>h.key==="Cache-Control"&&h.value.includes("no-cache"))));
});

test("Worker presreće samo navigaciju na FireTrack; mrežni zahtjev, bez pohrane podataka, siguran offline prikaz", async()=>{
 const listeners=new Map(),fetches=[];let fail=false,skips=0,claims=0;
 const origin="https://firetrack-hr.web.app";
 const self={location:{origin},addEventListener:(k,fn)=>listeners.set(k,fn),clients:{claim:async()=>claims++},skipWaiting:async()=>skips++};
 runInNewContext(readFileSync("src/pwa/service-worker.js","utf8"),{self,URL,Response,fetch:async(request,opts)=>{fetches.push([request,opts]);if(fail)throw Error("offline");return new Response("live")}}); // no Cache Storage in this harness
 function navigate(url,method="GET",mode="navigate"){
  let response;listeners.get("fetch")({request:{url,method,mode},respondWith:r=>{response=r;}});return response;
 }
 const response=await navigate(origin+"/?v=1");assert.equal(await response.text(),"live");assert.equal(fetches[0][1].cache,"no-store");
 for(const [url,method,mode] of [[origin+"/__/auth/handler","GET","navigate"],[origin+"/assets/index.js","GET","cors"],[origin+"/api","POST","cors"],["https://firestore.googleapis.com/x","GET","cors"],["https://other.example/","GET","navigate"]])assert.equal(navigate(url,method,mode),undefined);
 fail=true;const offline=await navigate(origin+"/");assert.equal(offline.status,503);assert.match(await offline.text(),/Nema internetske veze/);assert.equal(skips,0);
 let awaited;listeners.get("message")({data:{type:"unknown"},waitUntil:p=>{awaited=p;}});assert.equal(skips,0);
 listeners.get("message")({data:{type:"FT_ACTIVATE_UPDATE"},waitUntil:p=>{awaited=p;}});await awaited;assert.equal(skips,1);
 listeners.get("activate")({waitUntil:p=>{awaited=p;}});await awaited;assert.equal(claims,1);
});

test("Instalacija i dobrovoljno ažuriranje povezani su s prijavom i početnom; nema automatskog reloada",()=>{
 const source=readFileSync("src/pwa/PwaProvider.jsx","utf8");
 assert.match(source,/beforeinstallprompt/);assert.match(source,/updateViaCache:"none"/);
 assert.match(source,/if\(requested.current\)\{requested.current=false;window.location.reload\(\);\}/);
 assert.match(source,/window.confirm\(/);assert.match(source,/FT_ACTIVATE_UPDATE/);
 for(const path of ["src/pages/Prijava.jsx","src/pages/Pocetna.jsx"])assert.match(readFileSync(path,"utf8"),/<PwaInstall\/>/);
 assert.match(readFileSync("vite.config.js","utf8"),/fileName:'sw.js'/);
});

test("Zatvaranje obavijesti ne aktivira ažuriranje i nova prijava ponovno prikazuje verziju",()=>{
 const source=readFileSync("src/pwa/PwaProvider.jsx","utf8");
 assert.match(source,/onAuthStateChanged\(auth,user=>\{if\(user\)setDismissedWorker\(null\);\}\)/);
 assert.match(source,/showUpdate=!!waiting && \(updating \|\| waiting!==dismissedWorker\)/);
 assert.match(source,/\(!online\|\|showUpdate\)/);
 assert.match(source,/className="ft-pwa-dismiss" onClick=\{\(\)=>setDismissedWorker\(waiting\)\} disabled=\{updating\}/);
 assert.doesNotMatch(source,/sessionStorage|localStorage/);
});
