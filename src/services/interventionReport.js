import {jsPDF} from "jspdf";
import regular from "../assets/reportFont-regular.js";
import bold from "../assets/reportFont-bold.js";
import {attendanceRange,attendanceRecords} from "../pages/attendanceUtils.js";
import {eventDate,memberIds,durationLabel,interventionKindLabel} from "../pages/dogadajiUtils.js";
import {interventionPath} from "../pages/interventionCatalog.js";
import {interventionDetailRows} from "../pages/interventionDetails.js";
import {validatePhotos} from "./interventionPhotos.js";

const M=15,W=180,BOTTOM=275;
const red=[171,36,39],ink=[30,41,59],muted=[100,116,139],pale=[244,246,248];
const date=v=>{const d=eventDate(v);return d?new Intl.DateTimeFormat("hr-HR",{timeZone:"Europe/Zagreb",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(d):"Nije evidentirano";};
const display=v=>String(v??"").trim()||"Nije evidentirano";
const asArray=v=>Array.isArray(v)?v:[];
export function createInterventionReport({event,orgName,clanovi=[],vozila=[],oprema=[],photos=[]}){
  validatePhotos(photos);
  if(Number(event.intervencijaFotoCount||0)!==photos.length)throw Error("Fotografski prilozi nisu potpuni.");
  const pdf=new jsPDF({unit:"mm",format:"a4",compress:true});
  pdf.addFileToVFS("FT-Regular.ttf",regular);pdf.addFont("FT-Regular.ttf","FT","normal");
  pdf.addFileToVFS("FT-Bold.ttf",bold);pdf.addFont("FT-Bold.ttf","FT","bold");
  pdf.setProperties({title:"Izvještaj o vatrogasnoj intervenciji – "+display(event.naziv),author:orgName||"FireTrack",subject:"Evidencija vatrogasne intervencije"});
  let y=0,sectionNo=0;
  function font(size=10,weight="normal",color=ink){pdf.setFont("FT",weight);pdf.setFontSize(size);pdf.setTextColor(...color);}
  function lines(value,width,size=10,weight="normal"){font(size,weight);return pdf.splitTextToSize(display(value),width);}
  function pageHeader(first){
    pdf.setFillColor(...red);pdf.rect(0,0,210,3,"F");
    font(10,"bold",red);pdf.text("FIRETRACK",M,12);
    font(8,"normal",muted);pdf.text(first?"EVIDENCIJA INTERVENCIJA":"IZVJEŠTAJ O INTERVENCIJI",195,12,{align:"right"});
    pdf.setDrawColor(225,229,234);pdf.line(M,16,195,16);y=23;
  }
  function nextPage(){pdf.addPage();pageHeader(false);}
  function ensure(height){if(y+height>BOTTOM)nextPage();}
  function paragraph(value,{size=10,weight="normal",color=ink,x=M,width=W,leading=5,gap=2}={}){
    const wrapped=lines(value,width,size,weight);
    for(const line of wrapped){ensure(leading);font(size,weight,color);pdf.text(line,x,y+leading-1);y+=leading;}
    y+=gap;
  }
  function section(title){ensure(17);y+=3;pdf.setFillColor(...pale);pdf.roundedRect(M,y,W,8,1.5,1.5,"F");font(10,"bold",red);pdf.text(String(++sectionNo).padStart(2,"0")+"  "+title,M+3,y+5.4);y+=11;}
  function field(label,value){ensure(13);paragraph(label,{size:8,weight:"bold",color:muted,leading:4,gap:0});paragraph(value);}
  function table(headers,rows,widths){
    const header=()=>{pdf.setFillColor(...ink);pdf.rect(M,y,W,8,"F");let x=M;font(8,"bold",[255,255,255]);headers.forEach((h,i)=>{pdf.text(h,x+2,y+5.2);x+=widths[i];});y+=8;};
    ensure(18);header();
    rows.forEach((row,index)=>{
      const cells=row.map((v,i)=>lines(v,widths[i]-4,9));
      const total=Math.max(...cells.map(c=>c.length));
      // Slice unusually long rows across pages rather than clipping.
      let offset=0;
      while(offset<total){
        if(y+10>BOTTOM){nextPage();header();}
        const capacity=Math.max(1,Math.floor((BOTTOM-y-4)/4.3));
        const count=Math.min(capacity,total-offset),height=count*4.3+4;
        if(index%2===0){pdf.setFillColor(...pale);pdf.rect(M,y,W,height,"F");}
        let x=M;font(9);cells.forEach((cell,i)=>{cell.slice(offset,offset+count).forEach((line,j)=>pdf.text(line,x+2,y+4.8+j*4.3));x+=widths[i];});
        y+=height;offset+=count;
        if(offset<total){nextPage();header();}
      }
    });
    y+=3;
  }
  pageHeader(true);
  paragraph(orgName||"Vatrogasno društvo",{size:12,weight:"bold",leading:6});
  paragraph("IZVJEŠTAJ O VATROGASNOJ INTERVENCIJI",{size:17,weight:"bold",leading:8});
  paragraph(event.naziv,{size:14,weight:"bold",color:red,leading:7});
  paragraph("Evidencijski ID: "+display(event.id),{size:8,color:muted,leading:4});
  section("Osnovni podaci");
  field("Klasifikacija intervencije",interventionPath({...event,vrstaDogadaja:"intervention"})||event.tip);
  field("Oznaka intervencije",interventionKindLabel(event));
  field("Broj dojavnice",event.brojDojavnice);
  field("Lokacija",event.lokacija);
  const range=attendanceRange(event.pocetak,event.kraj);
  table(["Početak","Završetak","Trajanje"],[[date(event.pocetak),date(event.kraj),range?durationLabel(range.minutes):"Nije evidentirano"]],[67,67,46]);
  field("Voditelj / izvjestitelj",event.voditelj);
  section("Opis i tijek intervencije");paragraph(event.opis);
  const ids=memberIds(event),records=attendanceRecords(event),recorded=ids.filter(id=>records.has(id));
  section("Sudionici");
  paragraph("Ukupno članova: "+ids.length+"  |  Evidentirano vrijeme: "+recorded.length+"/"+ids.length+"  |  Zbroj evidentiranog rada: "+durationLabel(recorded.reduce((n,id)=>n+records.get(id).minutes,0)),{size:9,leading:5});
  if(ids.length)table(["Član / uloga","Od – do","Trajanje"],ids.map(id=>{
    const c=asArray(clanovi).find(x=>x.id===id),r=records.get(id),range=r&&attendanceRange(r.pocetak,r.kraj);
    return [c?[c.ime,c.prezime].filter(Boolean).join(" ")+(c.uloga?"\n"+c.uloga:""):"Član nije u evidenciji",range?date(range.pocetak)+"\n"+date(range.kraj):"—",r?durationLabel(r.minutes):"Nije evidentirano"];
  }),[82,64,34]);else paragraph("Nema evidentiranih sudionika.");
  section("Vozila i oprema");
  const vehicles=asArray(event.vozila).map(id=>{const v=asArray(vozila).find(x=>x.id===id);return v?[v.oznaka,v.model,v.registracija].filter(Boolean).join(" · "):"Vozilo nije u evidenciji";});
  field("Angažirana vozila",vehicles.length?vehicles.join("\n"):"Nema evidentiranih vozila.");
  const equipment=asArray(event.oprema).map(id=>asArray(oprema).find(x=>x.id===id)?.naziv||"Oprema nije u evidenciji");
  field("Korištena oprema",equipment.length?equipment.join("\n"):"Nema evidentirane opreme.");
  const trips=asArray(vozila).flatMap(v=>asArray(v.operativniIzlasci).filter(t=>t.eventId===event.id).map(t=>[v.oznaka||v.model,date(t.izlazak),date(t.povratak)]));
  if(trips.length)table(["Povezani izlazak","Odlazak","Povratak"],trips,[60,60,60]);
  ensure(50);section("Utrošena sredstva za gašenje");
  const entries=interventionDetailRows(event.intervencijaDetalji);
  table(["Sredstvo","Evidentirana količina"],entries.slice(0,3),[90,90]);
  field(...entries[3]);
  section("Druge postrojbe i žurne službe");
  entries.slice(4).forEach(([label,value])=>field(label,value));
  ensure(45);section("Potpis");
  ensure(29);y+=15;pdf.setDrawColor(...muted);pdf.line(M,y,M+75,y);pdf.line(120,y,195,y);font(8,"normal",muted);pdf.text("Izvjestitelj",M,y+5);pdf.text("Odgovorna osoba",120,y+5);y+=10;
  if(photos.length){
    nextPage();section("Fotografski prilozi");
    photos.forEach((p,index)=>{
      const scale=Math.min(W/p.width,100/p.height),w=p.width*scale,h=p.height*scale;
      const caption=lines((index+1)+". "+p.name,W,9);
      ensure(h+caption.length*4.5+10);
      pdf.addImage(p.dataUrl,"JPEG",M+(W-w)/2,y,w,h,undefined,"FAST");y+=h+2;
      paragraph((index+1)+". "+p.name,{size:9,color:muted,leading:4.5,gap:5});
    });
  }
  const total=pdf.getNumberOfPages();
  for(let i=1;i<=total;i++){pdf.setPage(i);pdf.setDrawColor(225,229,234);pdf.line(M,281,195,281);font(8,"normal",muted);pdf.text("FireTrack  ·  Izvoz evidencije",M,287);pdf.text("Stranica "+i+" / "+total,195,287,{align:"right"});}
  return pdf;
}
