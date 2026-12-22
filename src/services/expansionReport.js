import {jsPDF} from "jspdf";
import regular from "../assets/reportFont-regular.js";
import bold from "../assets/reportFont-bold.js";
export function documentPDF(org,title,sections,filename){
 const p=new jsPDF({unit:"mm",format:"a4",compress:true});
 p.addFileToVFS("FT-Regular.ttf",regular);p.addFont("FT-Regular.ttf","FT","normal");
 p.addFileToVFS("FT-Bold.ttf",bold);p.addFont("FT-Bold.ttf","FT","bold");
 let y=20;
 const head=()=>{p.setFont("FT","bold");p.setTextColor(173,38,33);p.setFontSize(18);p.text("FireTrack",15,15);p.setTextColor(30,41,59);p.setFontSize(10);p.text(String(org||"DVD"),195,15,{align:"right"});y=27;};
 head();p.setFontSize(16);p.text(title,15,y);y+=10;
 for(const [label,value] of sections){
  p.setFont("FT","normal");p.setFontSize(10);
  const lines=p.splitTextToSize(label+": "+String(value??"—"),180);
  for(const line of lines){if(y>275){p.addPage();head();p.setFont("FT","normal");p.setFontSize(10);}p.text(line,15,y);y+=5.5;}
  y+=2;
 }
 p.save(filename+".pdf");
}
