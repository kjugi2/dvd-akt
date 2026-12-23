import {backupSheets,backupFilename} from "./backupData.js";
import {validatePhotos} from "./interventionPhotos.js";
import {validateReportLogo} from "./reportSettings.js";

// Minimal OOXML workbook and ZIP (stored entries). No external service or additional dependency.
const encoder=new TextEncoder(), bytes=value=>typeof value==="string"?encoder.encode(value):value;
const crcTable=Uint32Array.from({length:256},(_,i)=>{
  let x=i;for(let j=0;j<8;j++)x=x&1?0xedb88320^(x>>>1):x>>>1;return x>>>0;
});
function crc32(data){let crc=0xffffffff;for(const b of data)crc=crcTable[(crc^b)&255]^(crc>>>8);return (crc^0xffffffff)>>>0;}
function header(length){const a=new Uint8Array(length),v=new DataView(a.buffer);return {a,u16:(o,n)=>v.setUint16(o,n,true),u32:(o,n)=>v.setUint32(o,n,true)};}
export function zipFiles(files){
  if(files.length>65535)throw Error("Previše datoteka u kopiji.");
  const chunks=[],central=[];let offset=0,centralSize=0;
  for(const [name,value] of files){
    const n=bytes(name),data=bytes(value),crc=crc32(data);
    if(n.length>65535||data.length>0xffffffff||offset+30+n.length+data.length>0xffffffff)throw Error("Kopija je prevelika.");
    const l=header(30);l.u32(0,0x04034b50);l.u16(4,20);l.u16(6,0x800);l.u16(12,33);l.u32(14,crc);l.u32(18,data.length);l.u32(22,data.length);l.u16(26,n.length);
    const c=header(46);c.u32(0,0x02014b50);c.u16(4,20);c.u16(6,20);c.u16(8,0x800);c.u16(14,33);c.u32(16,crc);c.u32(20,data.length);c.u32(24,data.length);c.u16(28,n.length);c.u32(42,offset);
    chunks.push(l.a,n,data);central.push(c.a,n);offset+=30+n.length+data.length;centralSize+=46+n.length;
  }
  if(offset+centralSize+22>0xffffffff)throw Error("Kopija je prevelika.");
  const e=header(22);e.u32(0,0x06054b50);e.u16(8,files.length);e.u16(10,files.length);e.u32(12,centralSize);e.u32(16,offset);
  const result=new Uint8Array(offset+centralSize+22);let p=0;
  for(const b of [...chunks,...central,e.a]){result.set(b,p);p+=b.length;}
  return result;
}
const xml=s=>String(s??"").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,"").replace(/_x[\da-fA-F]{4}_/g,s=>"_x005F_"+s.slice(1)).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
const ss="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const pkg="http://schemas.openxmlformats.org/package/2006/relationships";
const declaration='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function colName(n){let out="";for(n++;n>0;n=Math.floor((n-1)/26))out=String.fromCharCode(65+(n-1)%26)+out;return out;}
function cell(value,index,row,style){
  const ref=colName(index)+row;
  if(typeof value==="number"&&Number.isFinite(value))return '<c r="'+ref+'" s="'+style+'"><v>'+value+'</v></c>';
  let str=String(value??"");if(str.length>32767)str=str.slice(0,32735)+"… [cijeli sadržaj u JSON-u]";
  // Strings, including values starting with =, +, - or @, are literal inline text, never formulas.
  return '<c r="'+ref+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+xml(str)+'</t></is></c>';
}
function worksheet(sheet){
  if(sheet.headers.length>16384||sheet.rows.length>=1048576)throw Error("Evidencija je prevelika za jedan Excel list. Odaberi JSON.");
  const end=colName(sheet.headers.length-1)+(sheet.rows.length+1);
  const widths=sheet.headers.map((h,i)=>{
    const sample=sheet.rows.slice(0,100).map(row=>String(row[i]??"").split("\n")[0].length);
    return Math.min(46,Math.max(14,String(h).length+2,...sample.map(n=>n+2)));
  });
  const columns=widths.map((width,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+width+'" customWidth="1"/>').join("");
  const rows=[sheet.headers,...sheet.rows].map((row,i)=>{
    const lines=row.reduce((max,v,j)=>Math.max(max,String(v??"").slice(0,32767).split("\n").reduce((n,line)=>n+Math.max(1,Math.ceil(line.length/Math.max(8,widths[j]-2))),0)),1);
    const height=Math.min(130,Math.max(i===0?26:18,lines*15+4));
    return '<row r="'+(i+1)+'" ht="'+height+'" customHeight="1">'+row.map((v,j)=>cell(v,j,i+1,i===0?1:2)).join("")+'</row>';
  }).join("");
  return declaration+'<worksheet xmlns="'+ss+'"><dimension ref="A1:'+end+'"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>'+columns+'</cols><sheetData>'+rows+'</sheetData><autoFilter ref="A1:'+end+'"/></worksheet>';
}
const styles=declaration+'<styleSheet xmlns="'+ss+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFB91C1C"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
export function makeWorkbook(sheets){
  if(!sheets.length)throw Error("Nema listova za izvoz.");
  const used=new Set();
  const normalized=sheets.map(s=>{
    const base=String(s.name).replace(/[\\/\[\]*?:]/g," ").replace(/^'+|'+$/g,"").slice(0,31)||"List";
    let name=base,n=1;while(used.has(name.toLowerCase())){const suffix=" "+(++n);name=base.slice(0,31-suffix.length)+suffix;}
    used.add(name.toLowerCase());return {...s,name};
  });
  const overrides=normalized.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("");
  const files=[
    ["[Content_Types].xml",declaration+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+overrides+'</Types>'],
    ["_rels/.rels",declaration+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ["xl/workbook.xml",declaration+'<workbook xmlns="'+ss+'" xmlns:r="'+rel+'"><bookViews><workbookView/></bookViews><sheets>'+normalized.map((s,i)=>'<sheet name="'+xml(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("")+'</sheets></workbook>'],
    ["xl/_rels/workbook.xml.rels",declaration+'<Relationships xmlns="'+pkg+'">'+normalized.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join("")+'<Relationship Id="rIdStyles" Type="'+rel+'/styles" Target="styles.xml"/></Relationships>'],
    ["xl/styles.xml",styles],...normalized.map((s,i)=>["xl/worksheets/sheet"+(i+1)+".xml",worksheet(s)])
  ];return zipFiles(files);
}
const readme=backup=>"FIRETRACK – SIGURNOSNA KOPIJA\r\nDruštvo: "+backup.orgName+"\r\nIzrađeno: "+backup.finishedAt+"\r\n\r\nExcel: pregled, filtriranje i ispis odabranih evidencija.\r\nJSON: originalna struktura podataka s ID-jevima i putovima za budući povrat.\r\nFotografije (ako su odabrani događaji ili vozila): JPEG prilozi u ZIP-u i podaci u JSON-u. Excel sadrži samo popis priloga.\r\nAutomatski povrat još nije dostupan.\r\n"+backup.scope+"\r\nKopija nije šifrirana. Čuvajte je na zaštićenom disku.\r\n";
export function createBackupFile(backup,format){
  if(!["zip","xlsx","json"].includes(format))throw Error("Nepoznat format.");
  const json=()=>JSON.stringify(backup,null,2);
  const workbook=()=>makeWorkbook(backupSheets(backup));
  if(format==="xlsx")return {name:backupFilename(backup,"xlsx"),type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",content:workbook()};
  if(format==="json")return {name:backupFilename(backup,"json"),type:"application/json",content:bytes(json())};
  const photoFiles=(backup.collections.fotografije||[]).flatMap((record,ri)=>validatePhotos(record.data.images).map((photo,i)=>{
    const event=record.path.split("/")[3].replace(/[^a-zA-Z0-9_-]/g,"_").slice(0,100);
    const name=photo.name.replace(/\.[^.]+$/,"").replace(/[^\p{L}\p{N}_-]/gu,"_").slice(0,80)||"slika";
    return [(record.path.split("/")[2]==="vozila"?"Fotografije-vozila/":"Fotografije/")+(ri+1)+"-"+event+"/"+(i+1)+"-"+name+".jpg",Uint8Array.from(atob(photo.dataUrl.split(",")[1]),c=>c.charCodeAt(0))];
  }));
  const logoFiles=(backup.collections.postavkeIzvjestaja||[]).filter(r=>r.id==="pdf"&&r.data.logo).map(r=>["Postavke/logo-DVD.jpg",Uint8Array.from(atob(validateReportLogo(r.data.logo).dataUrl.split(",")[1]),c=>c.charCodeAt(0))]);
  return {name:backupFilename(backup,"zip"),type:"application/zip",content:zipFiles([["FireTrack-pregled.xlsx",workbook()],["FireTrack-podaci.json",json()],["PROCITAJ-ME.txt",readme(backup)],...photoFiles,...logoFiles])};
}
