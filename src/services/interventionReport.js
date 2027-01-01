import {eventEquipmentName} from "../pages/eventEquipment.js";
import {jsPDF} from "jspdf";
import regular from "../assets/reportFont-regular.js";
import bold from "../assets/reportFont-bold.js";
import {attendanceRange} from "../pages/attendanceUtils.js";
import {eventDate,durationLabel,interventionKindLabel,eventGroup,eventGroupLabel} from "../pages/dogadajiUtils.js";
import {interventionDetailRows} from "../pages/interventionDetails.js";
import {descriptionDraft,descriptionRuns} from "../pages/descriptionUtils.js";
import {reportParticipants} from "../pages/eventReportUtils.js";
import {validatePhotos} from "./interventionPhotos.js";
import {validateReportLogo} from "./reportSettings.js";

const M=12,W=186,RIGHT=M+W,BOTTOM=277;
const red=[183,32,27],ink=[27,29,32],muted=[100,105,111],pale=[244,245,246],headerGray=[231,233,235],lineGray=[211,214,218];
const display=v=>String(v??"").trim()||"Nije evidentirano";
const asArray=v=>Array.isArray(v)?v:[];
const fmt=(value,options)=>{const d=eventDate(value);return d?new Intl.DateTimeFormat("hr-HR",{timeZone:"Europe/Zagreb",...options}).format(d):"—";};
const day=v=>fmt(v,{day:"2-digit",month:"2-digit",year:"numeric"});
const time=v=>fmt(v,{hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const date=v=>eventDate(v)?day(v)+" "+time(v):"Nije evidentirano";
const TITLES={intervention:"IZVJEŠĆE O INTERVENCIJI",training:"IZVJEŠĆE O VJEŽBI",houseEntry:"IZVJEŠĆE O ULASKU U DOM",youth:"IZVJEŠĆE O PODMLATKU / MLADEŽI",activity:"IZVJEŠĆE O DOGAĐAJU"};

export function createEventReport({event,group=eventGroup(event),orgName,logo=null,reporter="",commander="",clanovi=[],vozila=[],oprema=[],photos=[],youthOnly=false}){
  const intervention=group==="intervention",title=TITLES[group]||TITLES.activity;
  validatePhotos(photos);validateReportLogo(logo);
  if(Number(event.intervencijaFotoCount||0)!==photos.length)throw Error("Fotografski prilozi nisu potpuni.");
  const pdf=new jsPDF({unit:"mm",format:"a4",compress:true});
  pdf.addFileToVFS("FT-Regular.ttf",regular);pdf.addFont("FT-Regular.ttf","FT","normal");
  pdf.addFileToVFS("FT-Bold.ttf",bold);pdf.addFont("FT-Bold.ttf","FT","bold");
  pdf.setProperties({title:title+" – "+display(event.naziv),author:orgName||"FireTrack",subject:eventGroupLabel(group)});
  let y=0;
  function font(size=10,weight="normal",color=ink){pdf.setFont("FT",weight);pdf.setFontSize(size);pdf.setTextColor(...color);}
  function lines(value,width,size=9.5,weight="normal"){font(size,weight);return pdf.splitTextToSize(display(value),width);}
  function rule(x1,y1,x2,y2,color=lineGray,thickness=.18){pdf.setDrawColor(...color);pdf.setLineWidth(thickness);pdf.line(x1,y1,x2,y2);}
  function image(photo,x,top,width,height){
    const scale=Math.min(width/photo.width,height/photo.height),w=photo.width*scale,h=photo.height*scale;
    pdf.addImage(photo.dataUrl,"JPEG",x+(width-w)/2,top+(height-h)/2,w,h,undefined,"FAST");
  }
  function pageHeader(first){
    const top=10,brandX=logo&&first?M+23:M;
    if(logo&&first){image(logo,M,top,19,19);rule(M+21,top,M+21,top+19,red,.45);}
    font(first?19:13,"bold",red);pdf.text("Fire",brandX,top+7);
    const fireWidth=pdf.getTextWidth("Fire");font(first?19:13,"bold",ink);pdf.text("Track",brandX+fireWidth,top+7);
    const leftWidth=99-(brandX-M),orgLines=lines(orgName||"Vatrogasno društvo",leftWidth,9,"bold");
    font(9,"bold",ink);orgLines.forEach((v,i)=>pdf.text(v,brandX,top+12+i*4));
    const rightLines=lines(title,82,first?11.8:9.5,"bold");font(first?11.8:9.5,"bold",ink);
    rightLines.forEach((v,i)=>pdf.text(v,RIGHT,top+5+i*4.8,{align:"right"}));
    const eventName=display(event.naziv);
    const subtitle=first&&intervention?"Broj dojavnice: "+display(event.brojDojavnice):first?"":eventName.length>120?eventName.slice(0,117)+"…":eventName;
    const subLines=subtitle?lines(subtitle,82,8.5):[];
    font(8.5,"normal",muted);subLines.forEach((v,i)=>pdf.text(v,RIGHT,top+7+rightLines.length*4.8+i*3.6,{align:"right"}));
    y=Math.max(top+(first?21:15),top+12+orgLines.length*4,top+7+rightLines.length*4.8+subLines.length*3.6)+2;
    rule(M,y,RIGHT,y,red,.55);y+=5;
  }
  function nextPage(){pdf.addPage();pageHeader(false);}
  function ensure(height){if(y+height>BOTTOM)nextPage();}
  function paragraph(value,{size=9.5,weight="normal",color=ink,x=M,width=W,leading=4.5,gap=2}={}){
    const wrapped=lines(value,width,size,weight);
    for(const line of wrapped){ensure(leading);font(size,weight,color);pdf.text(line,x,y+leading-1);y+=leading;}
    y+=gap;
  }
  function section(label,minBody=7){
    ensure(9+minBody);y+=2; font(12,"bold",red);
    pdf.text(label,M,y+4.4);const start=M+pdf.getTextWidth(label)+4;
    if(start<RIGHT)rule(start,y+5,RIGHT,y+5,red,.32);
    y+=8;
  }
  function richDescription(){
    if(!event.opis){paragraph("");return;}
    const runs=descriptionRuns(descriptionDraft(event));let x=M;
    const advance=()=>{y+=4.5;ensure(4.5);x=M;};
    ensure(4.5);
    for(const run of runs){
      const weight=run.bold?"bold":"normal";
      const words=run.text.match(/\r\n|\n|\r|[^\S\r\n]+|[^\s]+/gu)||[];
      for(const token of words){
        if(/^[\r\n]/.test(token)){advance();continue;}
        font(9.5,weight);const whitespace=/^\s+$/.test(token);
        if(whitespace&&x===M)continue;
        if(x+pdf.getTextWidth(token)>RIGHT&&x>M){advance();if(whitespace)continue;font(9.5,weight);}
        const draw=value=>{font(9.5,weight);const width=pdf.getTextWidth(value);pdf.text(value,x,y+3.5);
          if(run.underline&&value.trim())rule(x,y+4,x+width,y+4,ink,.18);x+=width;};
        if(pdf.getTextWidth(token)<=RIGHT-x){draw(token);continue;}
        let chunk="";
        for(const char of token){if(chunk&&pdf.getTextWidth(chunk+char)>RIGHT-x){draw(chunk);advance();font(9.5,weight);chunk="";}chunk+=char;}
        if(chunk)draw(chunk);
      }
    }
    y+=6.5;
  }
  // Compact rows with repeated headers and continuation of very long cells.
  function table(headers,rows,widths,{fields=false,total=null}={}){
    const rowLayout=(row,weight="normal")=>row.map((v,i)=>lines(v,widths[i]-4,9,fields&&i===0?"bold":weight));
    function paint(cells,offset,count,height,{head=false,summary=false}={}){
      let x=M;
      for(let i=0;i<widths.length;i++){
        const w=widths[i];
        if(head||summary||fields&&i===0){pdf.setFillColor(...(head||summary?headerGray:pale));pdf.rect(x,y,w,height,"F");}
        font(9,head||summary||fields&&i===0?"bold":"normal");
        cells[i].slice(offset,offset+count).forEach((v,j)=>pdf.text(v,x+2,y+4+j*4));
        if(!fields&&i>0)rule(x,y,x,y+height);
        x+=w;
      }
      rule(M,y+height,RIGHT,y+height);y+=height;
    }
    const header=()=>{
      if(!headers)return;
      const cells=rowLayout(headers,"bold"),size=Math.max(...cells.map(c=>c.length));
      paint(cells,0,size,size*4+2.2,{head:true});
    };
    ensure(headers?13:7);header();
    [...rows.map(row=>({row,summary:false})),...(total?[{row:total,summary:true}]:[])].forEach(({row,summary})=>{
      const cells=rowLayout(row,summary?"bold":"normal");const length=Math.max(...cells.map(c=>c.length));
      let offset=0;
      while(offset<length){
        if(y+6.2>BOTTOM){nextPage();header();}
        const cap=Math.max(1,Math.floor((BOTTOM-y-2.2)/4));
        const count=Math.min(cap,length-offset);paint(cells,offset,count,count*4+2.2,{summary});offset+=count;
        if(offset<length){nextPage();header();}
      }
    });
    y+=2;
  }
  function fields(rows){table(null,rows,[53,W-53],{fields:true});}
  function summary(){
    const range=attendanceRange(event.pocetak,event.kraj),differentDays=day(event.pocetak)!==day(event.kraj)&&!!eventDate(event.kraj);
    const cards=[["Datum",day(event.pocetak)],[group==="houseEntry"?"Dolazak":"Početak",time(event.pocetak)],[group==="houseEntry"?"Odlazak":"Završetak",differentDays?day(event.kraj)+"\n"+time(event.kraj):time(event.kraj)],["Trajanje",range?durationLabel(range.minutes):"—"]];
    const width=(W-3*2)/4,cells=cards.map(([label,value])=>({label,values:lines(value,width-6,11,"bold")}));
    const h=10+Math.max(...cells.map(c=>c.values.length))*4.8;ensure(h);
    cells.forEach(({label,values},i)=>{
      const x=M+i*(width+2);pdf.setFillColor(...pale);pdf.roundedRect(x,y,width,h,1,1,"F");
      font(8,"normal",muted);pdf.text(label,x+3,y+4.5);font(11,"bold",ink);values.forEach((v,j)=>pdf.text(v,x+3,y+10+j*4.8));
    });y+=h+3;
  }
  // As in the approved design, use two parallel compact panels only when both
  // fit. Long lists and long values use paginated full-width tables instead.
  function equipmentAndMedia(vehicles,equipment,entries){
    const left=[...vehicles.map(v=>["Vozilo",v]),...equipment.map(v=>["Oprema",v])];
    if(!left.length)left.push(["Stanje","Nema evidentiranih vozila ni opreme."]);
    if(!intervention){section("Vozila i oprema");fields(left);return;}
    const cw=(W-7)/2;
    const makeRows=(rows,widths)=>rows.map(row=>row.map((v,i)=>lines(v,widths[i]-4,9,i===0?"bold":"normal")));
    const leftW=[25,cw-25],rightW=[36,cw-36];
    const l=makeRows(left,leftW),r=makeRows(entries,rightW);
    const height=rows=>rows.reduce((n,row)=>n+Math.max(...row.map(c=>c.length))*4+2.2,0);
    const h=10+Math.max(height(l),height(r));
    if(h>75||y+h>BOTTOM){
      section("Vozila i oprema");fields(left);
      section("Sredstva za gašenje");fields(entries);return;
    }
    function panel(x,label,rows,widths){
      let yy=y+9;font(11.5,"bold",red);pdf.text(label,x,y+4.5);
      const start=x+pdf.getTextWidth(label)+3;if(start<x+cw)rule(start,y+5,x+cw,y+5,red,.3);
      for(const row of rows){
        const hh=Math.max(...row.map(c=>c.length))*4+2.2;
        pdf.setFillColor(...pale);pdf.rect(x,yy,widths[0],hh,"F");
        let xx=x;row.forEach((cell,i)=>{font(9,i===0?"bold":"normal");cell.forEach((v,j)=>pdf.text(v,xx+2,yy+4+j*4));xx+=widths[i];});
        rule(x,yy+hh,x+cw,yy+hh);yy+=hh;
      }
    }
    panel(M,"Vozila i oprema",l,leftW);panel(M+cw+7,"Sredstva za gašenje",r,rightW);y+=h+2;
  }
  pageHeader(true);
  const badge=intervention?event.aktivnostKategorijaNaziv||"Intervencija":eventGroupLabel(group);
  const badgeLines=lines(String(badge).toLocaleUpperCase("hr"),W-6,9.5,"bold");
  if(badgeLines.length===1){
    font(9.5,"bold",red);const bw=Math.min(W,pdf.getTextWidth(badgeLines[0])+6);
    pdf.setDrawColor(...red);pdf.setLineWidth(.3);pdf.roundedRect(M,y,bw,6,1,1,"S");pdf.text(badgeLines[0],M+3,y+4.2);y+=9;
  }else paragraph(badge,{size:9.5,weight:"bold",color:red,leading:4.5});
  paragraph(event.naziv,{size:20,weight:"bold",leading:8,gap:3});
  summary();
  section("Osnovni podaci");
  const info=[["Lokacija",event.lokacija],["Adresa",event.adresa]];
  if(intervention){
    info.push(["Vrsta",event.aktivnostNaziv||event.tip||event.aktivnostKategorijaNaziv||""]);
    if(event.intervencijaPodvrstaNaziv||event.intervencijaRucniNaziv)info.push(["Podvrsta / dodatni naziv",[...new Set([event.intervencijaPodvrstaNaziv,event.intervencijaRucniNaziv].filter(Boolean))].join(" · ")]);
    info.push(["Evidencija",interventionKindLabel(event)]);
  }else if(group==="houseEntry")info.push(["Razlog ulaska",event.razlogUlaska||(event.aktivnostNaziv!==eventGroupLabel(group)?event.aktivnostNaziv:"")]);
  else {const classification=[...new Set([event.aktivnostKategorijaNaziv,event.aktivnostNaziv||event.tip].filter(Boolean))].join(" › ");if(classification)info.push(["Kategorija / aktivnost",classification]);}
  if(event.voditelj)info.push([youthOnly?"Voditelj / mentor":"Voditelj događaja",event.voditelj]);
  if(youthOnly){for(const [label,value] of [["Ekipa",event.ekipa],["Plasman",event.plasman],["Rezultat",event.rezultat]])if(value)info.push([label,value]);}
  fields(info);
  section(intervention?"Opis intervencije":"Opis događaja");richDescription();
  const participants=reportParticipants(event,asArray(clanovi));
  section("Sudionici",13);
  if(participants.total){
    const n=participants.total,word=n%10===1&&n%100!==11?"član":n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14)?"člana":"članova";
    const totalLabel="Ukupno: "+n+" "+word+(participants.total!==participants.recorded?" · vrijeme "+participants.recorded+"/"+n:"");
    table(["Ime i prezime","Vrijeme sudjelovanja"],participants.rows,[119,67],{total:[totalLabel,participants.recorded?durationLabel(participants.minutes):"Nije evidentirano"]});
  }else paragraph("Nema evidentiranih sudionika.");
  const vehicles=asArray(event.vozila).map(id=>{const v=asArray(vozila).find(x=>x.id===id);return v?[v.oznaka,v.model,v.registracija].filter(Boolean).join(" · ")||"Vozilo bez naziva":"Vozilo nije u evidenciji";});
  const equipment=asArray(event.oprema).map(id=>eventEquipmentName(event,id,asArray(oprema).find(x=>x.id===id)?.naziv)||"Oprema nije u evidenciji");
  const details=interventionDetailRows(event.intervencijaDetalji).map(([label,value])=>[label==="CO₂"?"CO2":label,value]);
  if(!youthOnly)equipmentAndMedia(vehicles,equipment,details.slice(0,4));
  if(intervention&&event.intervencijaDetalji?.ostalaSredstva){fields([details[4]]);}
  const trips=asArray(vozila).flatMap(v=>asArray(v.operativniIzlasci).filter(t=>t.eventId===event.id).map(t=>[v.oznaka||v.model,date(t.izlazak),date(t.povratak)]));
  if(trips.length){section("Povezani izlasci vozila",13);table(["Vozilo","Odlazak","Povratak"],trips,[60,63,63]);}
  if(intervention){section("Druge postrojbe i žurne službe");fields(details.slice(5));}
  const gap=16,signWidth=(W-gap)/2;
  const signers=[["Izvjestitelj",reporter],[youthOnly?"Voditelj / mentor":"Zapovjednik",commander]];
  const signNames=signers.map(([,name])=>name?lines(name,signWidth,9):[]);
  const signatureHeight=20+Math.max(...signNames.map(v=>v.length))*4;
  ensure(signatureHeight);y+=10;
  signers.forEach(([label],i)=>{
    const x=M+i*(signWidth+gap),center=x+signWidth/2;
    rule(x,y,x+signWidth,y,ink,.35);font(9.5,"bold");pdf.text(label,center,y+4.5,{align:"center"});
    font(9,"normal",muted);signNames[i].forEach((name,j)=>pdf.text(name,center,y+9+j*4,{align:"center"}));
  });
  y+=signatureHeight-10;
  if(photos.length){
    nextPage();section("Fotografski prilozi");
    photos.forEach((p,index)=>{
      const scale=Math.min(W/p.width,100/p.height),w=p.width*scale,h=p.height*scale;
      const caption=lines((index+1)+". "+p.name,W,9);
      ensure(h+caption.length*4.5+10);image(p,M+(W-w)/2,y,w,h);y+=h+2;
      paragraph((index+1)+". "+p.name,{size:9,color:muted,leading:4.5,gap:5});
    });
  }
  const total=pdf.getNumberOfPages();
  for(let i=1;i<=total;i++){
    pdf.setPage(i);rule(M,282,RIGHT,282,ink,.22);
    font(8,"bold",red);pdf.text("FireTrack",M,287);
    const x=M+pdf.getTextWidth("FireTrack")+2;
    font(8,"normal",muted);pdf.text("· Evidencija vatrogasnih aktivnosti",x,287);
    pdf.text(i+" / "+total,RIGHT,287,{align:"right"});
  }
  return pdf;
}

export function createInterventionReport(options){return createEventReport({...options,group:"intervention"});}
