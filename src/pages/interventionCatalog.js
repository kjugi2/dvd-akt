import {catalogKey,cleanName} from "./catalogUtils.js";

export const INTERVENTION_CATALOG_ID="__firetrack_intervention_catalog";
const MAX_NODES=250;
// Ključevi nisu izvedeni iz naziva: preimenovanje ne mijenja identitet.
const explosions=[
 ["tehnoloska","Tehnološka eksplozija"],
 ["tvari","Eksplozivne tvari i predmeti"],
 ["tlak","Posude pod tlakom"],
 ["ostale","Ostale eksplozije"],
];
const definitions=[
 ["pozar","Požarne intervencije",[
  ["stambeni","Požar stambenog objekta",[
   ["kuca","Obiteljska kuća"],["pomocni","Pomoćni objekt"],["zgrada","Stambena zgrada"],["turisticki","Turistički objekt ili vikendica"],
  ]],
  ["poslovni","Požar poslovnog objekta",[["samostojeci","Samostojeći poslovni objekt"],["unutar","Poslovni objekt unutar drugog objekta"]]],
  ["javni","Požar objekta javne namjene"],
  ["gospodarski","Požar gospodarskog objekta",[
   ["industrija","Industrijsko postrojenje"],["stala","Štagalj ili štala"],["skladiste","Skladište"],["energetika","Energetsko postrojenje"],["spremnik","Spremnik zapaljive tekućine"],
  ]],
  ["komunalni","Požar objekta komunalne namjene"],
  ["promet","Požar prometnog sredstva",[["cesta","Cestovno vozilo"],["vlak","Vlak"],["brod","Brod"],["zrakoplov","Zrakoplov ili helikopter"]]],
  ["otvoreno","Požar otvorenog prostora",[["poljoprivreda","Poljoprivredno zemljište"],["suma","Šuma i šumsko zemljište"],["zapusteno","Zapušteno zemljište"]]],
  ["dimnjak","Požar dimnjaka"],["eksplozija","Eksplozija",explosions],["ostalo","Ostale požarne intervencije"],
 ]],
 ["tehnicke","Tehničke intervencije",[
  ["prometna","Prometna nezgoda",[["spasavanje","Spašavanje unesrećenih osoba"],["uklanjanje","Uklanjanje vozila"],["ciscenje","Čišćenje prometnice"]]],
  ["visina","Spašavanje s visine i iz dubine"],["potraga","Potraga za nestalom osobom"],
  ["spasavanje_voda","Spašavanje na vodi i pod vodom",[["utopljenici","Spašavanje i izvlačenje utopljenika"],["zivotinje","Spašavanje životinja"],["pomoc","Tehnička pomoć pod vodom"]]],
  ["poplave","Radovi na vodi i zaštita od poplava",[["rad","Rad na vodi"],["nasip","Izrada nasipa"],["ispumpavanje","Ispumpavanje vode"]]],
  ["rusevine","Spašavanje iz ruševina"],
  ["objekt","Tehnička intervencija u objektu",[["vrata","Nasilno otvaranje vrata"],["zatvaranje","Zatvaranje vode, plina i struje"],["uklanjanje","Uklanjanje dijela objekta"]]],
  ["opasne","Intervencija s opasnim tvarima",[["proizvodnja","U proizvodnji"],["transport","U transportu"],["skladistenje","Pri skladištenju"]]],
  ["eksplozija","Eksplozija",explosions],["ostalo","Ostale tehničke intervencije"],
 ]],
 ["ostale","Ostale intervencije",[["voda","Prijevoz vode po nalogu"],["lazna","Lažna dojava"],["izvid","Izvid"]]],
];

export function defaultInterventionNodes(){
  const nodes={};
  function add(list,parentId=""){
    list.forEach(([key,naziv,children],order)=>{
      const id=(parentId||"int")+"_"+key;
      nodes[id]={naziv,parentId,order};
      if(children)add(children,id);
    });
  }
  add(definitions);
  return nodes;
}
export const isInterventionNodeId=id=>typeof id==="string"&&/^int_[a-zA-Z0-9_-]+$/.test(id);
export const regularCategories=rows=>(rows||[]).filter(r=>r.id!==INTERVENTION_CATALOG_ID);
export function interventionChildren(nodes,parentId=""){
  return Object.entries(nodes||{}).filter(([,n])=>n.parentId===parentId)
    .map(([id,n])=>({...n,id})).sort((a,b)=>a.order-b.order||a.naziv.localeCompare(b.naziv,"hr")||a.id.localeCompare(b.id));
}
export function interventionDepth(nodes,id){
  let depth=0;const seen=new Set();
  while(id){
    if(!Object.hasOwn(nodes,id)||seen.has(id))return Infinity;
    seen.add(id);depth++;id=nodes[id].parentId;
  }
  return depth;
}
export function interventionSubtree(nodes,id){
  if(!Object.hasOwn(nodes,id))return [];
  const result=[id],seen=new Set(result);
  for(let i=0;i<result.length;i++)for(const child of interventionChildren(nodes,result[i]))if(!seen.has(child.id)){seen.add(child.id);result.push(child.id);}
  return result;
}
export function validateInterventionNodes(nodes){
  if(!nodes||typeof nodes!=="object"||Array.isArray(nodes)||Object.keys(nodes).length>MAX_NODES)throw Error("Neispravan katalog intervencija.");
  const names=new Set();
  for(const [id,n] of Object.entries(nodes)){
    if(!isInterventionNodeId(id)||!n||typeof n.naziv!=="string"||!cleanName(n.naziv)||n.naziv.length>140||typeof n.parentId!=="string"||!Number.isSafeInteger(n.order)||n.order<0||interventionDepth(nodes,id)>3)throw Error("Neispravna stavka kataloga intervencija.");
    const key=n.parentId+"\n"+catalogKey(n.naziv);
    if(names.has(key))throw Error("Naziv već postoji na ovoj razini.");
    names.add(key);
  }
  return nodes;
}
export function interventionCatalogState(row){
  if(!row)return {nodes:defaultInterventionNodes(),version:0,error:""};
  try{
    if(!Number.isSafeInteger(row.version)||row.version<1)throw Error("Neispravna verzija kataloga.");
    return {nodes:validateInterventionNodes(row.nodes),version:row.version,error:""};
  }catch(e){return {nodes:{},version:0,error:e.message};}
}
export function changeInterventionNodes(nodes,change){
  validateInterventionNodes(nodes);
  const next={...nodes};
  if(change.kind==="delete"){
    const ids=interventionSubtree(nodes,change.id);
    if(!ids.length)throw Error("Stavka više nije dostupna.");
    ids.forEach(id=>delete next[id]);
  }else if(change.kind==="rename"){
    if(!Object.hasOwn(next,change.id))throw Error("Stavka više nije dostupna.");
    next[change.id]={...next[change.id],naziv:cleanName(change.naziv)};
  }else if(change.kind==="add"){
    const parentId=change.parentId||"";
    if(interventionDepth(nodes,parentId)>=3||!isInterventionNodeId(change.id)||Object.hasOwn(next,change.id))throw Error("Stavka se ne može dodati na ovu razinu.");
    const order=Math.max(-1,...interventionChildren(nodes,parentId).map(n=>n.order))+1;
    next[change.id]={naziv:cleanName(change.naziv),parentId,order};
  }else throw Error("Nepoznata promjena kataloga.");
  return validateInterventionNodes(next);
}
export function manualInterventionAllowed(rootId,typeId){return rootId==="int_ostale"||["int_pozar_ostalo","int_tehnicke_ostalo"].includes(typeId);}
export function interventionPath(event){
  if(event?.vrstaDogadaja!=="intervention")return "";
  return [event.aktivnostKategorijaNaziv,event.aktivnostNaziv,event.intervencijaPodvrstaNaziv,event.intervencijaRucniNaziv].filter(Boolean).join(" › ");
}
// Na novim / izmijenjenim odabirima prihvaćamo samo stvarne veze roditelj–dijete.
// Povijesne oznake (čak i obrisane iz kataloga) mogu ostati pri uređivanju događaja.
export function interventionSelection(nodes,ids,original=null,manualName=""){
  const [rootId="",typeId="",subId=""]=ids;
  if(manualName.length>200)throw Error("Dodatni naziv može imati najviše 200 znakova.");
  if(rootId==="int_ostale"&&!typeId&&!manualName.trim())throw Error("Upiši naziv ostale intervencije ili odaberi vrstu.");
  const previous=[original?.aktivnostKategorijaId||"",original?.aktivnostId||"",original?.intervencijaPodvrstaId||""];
  if(original?.vrstaDogadaja==="intervention"&&ids.every((id,i)=>id===previous[i])){
    return [original.aktivnostKategorijaNaziv||"",original.aktivnostNaziv||"",original.intervencijaPodvrstaNaziv||""];
  }
  if(!rootId||!Object.hasOwn(nodes,rootId)||nodes[rootId].parentId!=="")throw Error("Odaberi skupinu intervencije.");
  const types=interventionChildren(nodes,rootId);
  if(types.length&&!(rootId==="int_ostale"&&!typeId&&manualName.trim())&&(!typeId||!Object.hasOwn(nodes,typeId)||nodes[typeId].parentId!==rootId))throw Error("Odaberi vrstu intervencije.");
  if(typeId&&(!Object.hasOwn(nodes,typeId)||nodes[typeId].parentId!==rootId))throw Error("Vrsta ne pripada odabranoj skupini.");
  const subs=typeId?interventionChildren(nodes,typeId):[];
  if(subs.length&&(!subId||!Object.hasOwn(nodes,subId)||nodes[subId].parentId!==typeId))throw Error("Odaberi podvrstu intervencije.");
  if(subId&&(!typeId||!Object.hasOwn(nodes,subId)||nodes[subId].parentId!==typeId))throw Error("Podvrsta ne pripada odabranoj vrsti.");
  return [nodes[rootId].naziv,typeId?nodes[typeId].naziv:"",subId?nodes[subId].naziv:""];
}
