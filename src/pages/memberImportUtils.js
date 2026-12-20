import {memberPayload,normalizeMemberDate,normalizeSpecialties} from "./clanoviUtils.js";

const fold=v=>String(v??"").trim().toLocaleLowerCase("hr").normalize("NFD").replace(/\p{Diacritic}/gu,"").replace(/đ/g,"d").replace(/\s+/g," ");
const clean=v=>String(v??"").trim();
export const IMPORT_HEADER="Ime;Prezime;Datum rođenja;Ime roditelja;OIB;Vrsta članstva;Dužnosti";
const nameKey=r=>fold(r.ime)+"|"+fold(r.prezime);
function samePerson(a,b){
  if(clean(a.oib)&&clean(b.oib)&&clean(a.oib)===clean(b.oib))return true;
  if(nameKey(a)!==nameKey(b))return false;
  const ad=normalizeMemberDate(a.datumRodenja),bd=normalizeMemberDate(b.datumRodenja);
  return !ad||!bd||ad===bd;
}
export function partitionMembers(rows,existing=[]){
  const accepted=[],skipped=[];
  for(const row of rows){
    if(existing.some(e=>samePerson(e,row.payload))||accepted.some(e=>samePerson(e.payload,row.payload)))skipped.push(row);
    else accepted.push(row);
  }
  return {accepted,skipped};
}
export function parseMemberImport(text){
  const lines=String(text||"").replace(/^\uFEFF/,"").split(/\r?\n/).map((text,index)=>({text,index:index+1})).filter(l=>l.text.trim());
  const rows=[],errors=[];
  if(lines.length>101)return {rows,errors:["Najviše 100 članova po unosu."]};
  for(const {text:line,index} of lines){
    const delimiter=line.includes("\t")?"\t":";";
    const parts=line.split(delimiter).map(clean);
    if(fold(parts[0])==="ime"&&fold(parts[1])==="prezime")continue;
    if(parts.length!==7){errors.push("Redak "+index+": očekuje se 7 stupaca.");continue;}
    const [ime,prezime,datum,imeRoditelja,oib,uloga,duznosti]=parts;
    if(!ime||!prezime||!uloga){errors.push("Redak "+index+": ime, prezime i vrsta članstva su obavezni.");continue;}
    if(datum&&!normalizeMemberDate(datum)){errors.push("Redak "+index+": neispravan datum rođenja.");continue;}
    if(oib&&!/^\d{11}$/.test(oib)){errors.push("Redak "+index+": OIB mora imati 11 znamenki.");continue;}
    rows.push({line:index,payload:memberPayload({ime,prezime,datumRodenja:datum,imeRoditelja,oib,uloga,duznosti:normalizeSpecialties(duznosti)})});
  }
  if(rows.length>100)errors.push("Najviše 100 članova po unosu.");
  return {rows,errors};
}
