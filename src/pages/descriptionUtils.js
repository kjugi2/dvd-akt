// Store plain text for search/exports and an optional safe formatting source.
// Only paired ** (bold) and __ (underline) delimiters are recognized; no HTML.
export const escapeDescription = value => String(value??"").replace(/[\\*_]/g,"\\$&");
export function descriptionRuns(value){
  const source=String(value??"");
  const tokens=source.match(/\\[\\*_]|\*\*|__|[\s\S]/gu)||[];
  const counts={"**":0,"__":0};
  for(const token of tokens)if(token in counts)counts[token]++;
  const styles={"**":false,"__":false},runs=[];
  for(const token of tokens){
    if(token in counts&&counts[token]>=2){styles[token]=!styles[token];counts[token]-=styles[token]?0:2;continue;}
    const text=token.startsWith("\\")&&token.length===2?token.slice(1):token;
    const bold=styles["**"],underline=styles["__"],prev=runs.at(-1);
    if(prev&&prev.bold===bold&&prev.underline===underline)prev.text+=text;
    else runs.push({text,bold,underline});
  }
  return runs;
}
export function descriptionPayload(source){
  const opis=descriptionRuns(source).map(r=>r.text).join("").trim();
  return {opis,opisRich:String(source??"").trim()};
}
export function descriptionDraft(event={}){
  const plain=String(event.opis??"");
  return typeof event.opisRich==="string"&&descriptionPayload(event.opisRich).opis===plain.trim()?event.opisRich:escapeDescription(plain);
}
export function formatDescriptionSelection(source,start,end,marker){
  if(!["**","__"].includes(marker))return {source,start,end};
  const text=source.slice(start,end);
  if(source.slice(start-2,start)===marker&&source.slice(end,end+2)===marker)return {source:source.slice(0,start-2)+text+source.slice(end+2),start:start-2,end:end-2};
  return {source:source.slice(0,start)+marker+text+marker+source.slice(end),start:start+2,end:end+2};
}
