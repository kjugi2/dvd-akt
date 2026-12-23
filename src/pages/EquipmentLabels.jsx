import {useState,useEffect,useRef} from "react";
import {useSearchParams} from "react-router-dom";
import {Page,Panel,useExpansion,Badge,Empty,DataTable,RouteButton,num} from "../components/ExpansionUI";
import {equipmentQRLink,drawQR} from "./qrUtils";
import {assetLocation} from "./evidencijaUtils";
export function QR({url}){const ref=useRef(null);const [error,setError]=useState("");useEffect(()=>{try{drawQR(ref.current,url);setError("");}catch(e){setError(e.message);}},[url]);return <><canvas ref={ref} hidden={!!error} aria-label="QR kod opreme"/>{error&&<p>{error}</p>}</>;}
export async function labelsPDF(orgId,orgName,labels,width){
 const [{jsPDF},{default:regular}]=await Promise.all([import("jspdf"),import("../assets/reportFont-regular.js")]);
 const pdf=new jsPDF({unit:"mm",format:"a4"});pdf.addFileToVFS("FT.ttf",regular);pdf.addFont("FT.ttf","FT","normal");pdf.setFont("FT");
 const height=width+13,cols=Math.floor(190/width),spacing=190/cols;
 let x=0,y=10;
 for(const {asset,unit,url} of labels){if(y+height>287){pdf.addPage();y=10;x=0;}
  const left=10+x*spacing,canvas=document.createElement("canvas");drawQR(canvas,url||equipmentQRLink(orgId,asset.id,unit),6);
  pdf.setDrawColor(190);pdf.rect(left,y,width,height);pdf.addImage(canvas.toDataURL("image/png"),"PNG",left+3,y+1,width-6,width-6);
  pdf.setFontSize(9);pdf.text(asset.inv+(unit?" / "+unit:""),left+width/2,y+width-1,{align:"center"});
  pdf.setFontSize(7);pdf.text(pdf.splitTextToSize(asset.naziv,width-4).slice(0,2),left+width/2,y+width+4,{align:"center"});
  pdf.setFontSize(6);pdf.text(String(orgName||"FireTrack").slice(0,28),left+width/2,y+height-2,{align:"center"});
  if(++x>=cols){x=0;y+=height;}
 }
 pdf.save("FireTrack-QR-naljepnice.pdf");
}
export default function EquipmentLabels(){
 const ctx=useExpansion("qrOprema",["inventar"]),[params,setParams]=useSearchParams();
 const [query,setQuery]=useState(""),[selected,setSelected]=useState([]),[individual,setIndividual]=useState(false),[width,setWidth]=useState(40);
 const asset=ctx.data.inventar.find(a=>a.id===params.get("oprema")),unit=params.get("komad");
 const unitValid=!!unit&&/^[1-9]\d*$/.test(unit)&&["kom","par","komplet"].includes(asset?.jedinica)&&Number(unit)<=Number(asset?.kolicina);
 const rows=ctx.data.inventar.filter(a=>[a.inv,a.naziv,a.kategorija,a.lokacija].join(" ").toLocaleLowerCase("hr").includes(query.toLocaleLowerCase("hr")));
 const labels=ctx.data.inventar.filter(a=>selected.includes(a.id)).flatMap(a=>individual&&["kom","par","komplet"].includes(a.jedinica)&&Number.isInteger(Number(a.kolicina))&&Number(a.kolicina)>1?Array.from({length:Math.min(Number(a.kolicina),501)},(_,i)=>({asset:a,unit:i+1})):[{asset:a,unit:null}]);
 const show=a=>setParams({oprema:a.id},{replace:true});
 const print=()=>ctx.perform(()=>{if(!labels.length||labels.length>500)throw Error("Odaberi najviše 500 naljepnica po ispisu.");return labelsPDF(ctx.orgId,ctx.orgName,labels,Number(width));},"PDF naljepnice pripremljene.");
 if(params.get("oprema"))return <Page title="QR pregled opreme" subtitle="Identifikacija inventarske stavke" ctx={ctx} action={<button className="bk-quiet" onClick={()=>setParams({},{replace:true})}>Sve QR naljepnice</button>}>{!ctx.readyBy.inventar?<Empty title="Oprema se učitava ili nije dostupna."/>:!asset?<Empty title="Stavka ne postoji ili nemaš pravo pregleda."/>:<Panel title={asset.inv+" · "+asset.naziv}><div className="fx-grid"><div className="fx-qr"><QR url={equipmentQRLink(ctx.orgId,asset.id,unitValid?Number(unit):null)}/><b>{asset.inv}{unitValid?" / "+unit:""}</b></div><div className="fx-card"><p>{asset.kategorija}</p><p>{asset.lokacija}{asset.podlokacija?" · "+asset.podlokacija:""}</p><p>{num(asset.kolicina)} {asset.jedinica}</p><Badge>{asset.stanje}</Badge><Badge>{asset.status}</Badge>{unit&&!unitValid&&<p className="fx-muted">Oznaka komada više nije u aktualnoj količini.</p>}{unitValid&&<p className="fx-muted">Komad {unit} – oznaka unutar skupne inventarske stavke, ne zasebno knjiženje zalihe.</p>}</div></div><div className="fx-actions"><RouteButton to={ctx.route("inventura",{oprema:asset.id})}>Detalji u inventuri</RouteButton>{ctx.canView("posudbe")&&<RouteButton to={ctx.route("posudbe",{oprema:asset.id,novi:1})}>Posudba</RouteButton>}{ctx.canView("kontrolnaKnjiga")&&<RouteButton to={ctx.route("kontrolna-knjiga",{oprema:asset.id})}>Kontrolna knjiga</RouteButton>}{ctx.canView("inventar")&&<RouteButton to={ctx.route("inventura",{oprema:asset.id,operativa:"faultStart",izvor:"inventar",stavka:asset.id})}>Prijava kvara</RouteButton>}</div></Panel>}</Page>;
 return <Page title="QR kodovi i naljepnice" subtitle="Lokalno generiranje naljepnica povezanih s inventurom" ctx={ctx}><Panel title="Priprema ispisa"><div className="fx-toolbar"><input value={query} onChange={e=>setQuery(e.target.value)} type="search" placeholder="Pretraži inventuru…" aria-label="Pretraži inventuru"/><label className="fx-check"><input type="checkbox" checked={individual} onChange={e=>setIndividual(e.target.checked)}/>Naljepnica za svaki komad</label><select value={width} onChange={e=>setWidth(e.target.value)} aria-label="Širina naljepnice"><option value="30">30 mm</option><option value="40">40 mm</option><option value="50">50 mm</option></select><button className="bk-primary" disabled={!labels.length||labels.length>500||ctx.busy} onClick={print}>PDF ({labels.length})</button></div><div className="fx-actions"><button className="bk-quiet" onClick={()=>setSelected([...new Set([...selected,...rows.map(a=>a.id)])])}>Označi prikazane</button><button className="bk-quiet" onClick={()=>setSelected([])}>Poništi odabir</button></div><p className="fx-muted">QR sadrži samo poveznicu na FireTrack. Kod skeniranja primjenjuju se korisničke dozvole. Naljepnice vode na službenu online adresu, pa ih koristi nakon objave verzije. Pojedinačne naljepnice numeriraju komade skupne stavke; ne stvaraju novu zalihu.</p><DataTable rows={rows} columns={[["select","Odabir",r=><input type="checkbox" checked={selected.includes(r.id)} aria-label={"Odaberi "+r.inv} onChange={e=>setSelected(s=>e.target.checked?[...s,r.id]:s.filter(id=>id!==r.id))}/>],["inv","Inv. broj"],["naziv","Oprema"],["kolicina","Količina",r=>num(r.kolicina)+" "+r.jedinica],["lokacija","Lokacija"],["preview","Pregled",r=><button className="bk-quiet" onClick={()=>show(r)}>QR pregled</button>]]}/></Panel></Page>;
}
