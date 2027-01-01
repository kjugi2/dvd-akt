import {moduleEnabled,YOUTH_LABELS} from "./orgMode.js";
// Dozvola se odnosi na račun za prijavu, ne na vatrogasnu dužnost.
export const MODULES = [
  ["terminal","Terminal spremišta","/terminal"],
  ["oglasnaPloca","Oglasna ploča","/oglasna-ploca"],
  ["postavkeDrustva","Postavke društva","/postavke-drustva"],
  ["kalendar","Kalendar","/kalendar"],
  ["prijedlozi","Prijedlozi","/prijedlozi"],
  ["zadaci","Zadaci i nabava","/zadaci"],
  ["najamDoma","Najam vatrogasnog doma","/najam-doma"],
  ["preglediVozila","Kontrolne liste vozila","/kontrolne-liste"],
  ["popisOpreme","Popis opreme","/popis-opreme"],
  ["qrOprema","QR kodovi i naljepnice","/qr-oprema"],
  ["gorivo","Evidencija goriva","/gorivo"],
  ["osobnaOprema","Osobni kartoni opreme","/osobna-oprema"],
  ["hidranti","Hidrantska mreža","/hidranti"],
  ["dogadaji","Događaji","/dogadaji"],
  ["oprema","Događaji – oprema","/dogadaji-oprema"],
  ["aktivnosti","Događaji – popis aktivnosti","/dogadaji-aktivnosti"],
  ["statistika","Statistika","/statistika"],
  ["clanovi","Članovi","/clanovi"],
  ["vozila","Vozila – popis vozila","/vozila"],
  ["kilometraza","Kilometar knjižica","/kilometar-knjizica"],
  ["odrzavanjeVozila","Održavanje vozila","/odrzavanje-vozila"],
  ["podmladak","Djeca / mladež","/podmladak"],
  ["zaduzenja","Knjiga zaduženja","/knjiga-zaduzenja"],
  ["posudbe","Posudba opreme","/posudbe"],
  ["kontrolnaKnjiga","Kontrolna knjiga opreme","/kontrolna-knjiga"],
  ["inventar","Inventura","/inventura"],
  ["atesti","Pregled opreme – atesti","/atesti"],
  ["izvjestajiSjednica","Izvještaji","/izvjestaji-sjednica"],
];
// Svaka stranica ima zaseban ključ. Grupa u izborniku samo okuplja vidljive stranice.
export const NAV_GROUPS = [
  {id:"terminal",label:"Terminal spremišta",keys:["terminal"]},
  {id:"communication",label:"Komunikacija",keys:["oglasnaPloca"]},
  {id:"society",label:"Postavke društva",keys:["postavkeDrustva"]},
  {id:"calendar",label:"Kalendar",icon:"calendar",main:"kalendar",keys:["kalendar","najamDoma"]},
  {id:"events",label:"Događaji",icon:"calendar",main:"dogadaji",keys:["dogadaji","oprema","aktivnosti"]},
  {id:"vehicles",label:"Vozila",icon:"truck",keys:["vozila","kilometraza","odrzavanjeVozila","preglediVozila","gorivo"]},
  {id:"members",label:"Članstvo",icon:"users",main:"clanovi",keys:["clanovi","podmladak","osobnaOprema"]},
  {id:"equipment",label:"Oprema",icon:"equipment",keys:["popisOpreme","inventar","qrOprema","posudbe","zaduzenja","kontrolnaKnjiga","atesti"]},
  {id:"planning",label:"Planiranje",icon:"clipboard",keys:["prijedlozi","zadaci"]},
  {id:"hydrants",label:"Hidranti",keys:["hidranti"]},
  {id:"reports",label:"Statistika i izvještaji",keys:["statistika","izvjestajiSjednica"]},
];
export const LEVELS = ["Bez pristupa","Pregled","Unos i uređivanje","Unos, uređivanje i brisanje"];
export const LABELS = Object.fromEntries([...MODULES.map(([id,label])=>[id,label]),["lijecnicki","Uređivanje liječničkih"],["puniPrikaz","Puni prikaz aplikacije"]]);
export const KEYS = [...MODULES.map(([id])=>id),"lijecnicki","puniPrikaz"];
export const DATA_MODULE = {terminalPresence:"terminal",aktivnostiKategorije:"aktivnosti",skladiste:"zaduzenja",inventarBrojaci:"inventar",inventarPostavke:"inventar",inventarLokacije:"inventar",inventarOznake:"inventar",inventarPremjestanja:"inventar",inventure:"inventar",kalendarOdazivi:"kalendar",kalendarStanje:"kalendar",pregledPredlosci:"preglediVozila",osobnaOpremaZapisi:"osobnaOprema",hidrantPregledi:"hidranti"};
export const COLLECTIONS = [...MODULES.filter(([id])=>!["statistika","podmladak","qrOprema","popisOpreme","terminal"].includes(id)).map(([id])=>id),"aktivnostiKategorije","skladiste","inventarBrojaci","inventarPostavke","inventarLokacije","inventarOznake","inventarPremjestanja","inventure","kilometrazaStanje","odrzavanjeStanje","kalendarOdazivi","kalendarStanje","pregledPredlosci","osobnaOpremaZapisi","hidrantPregledi","postavkeIzvjestaja","profileChanges","terminalPresence","terminalLog"];
export function cleanPermissions(value={}) {
  return Object.fromEntries(KEYS.map(key=>[key,[0,1,2,3].includes(value?.[key])?value[key]:0]));
}
export function level(session,key) {
  if (!session || session.loading || session.active!==true) return 0;
  if (!moduleEnabled(session.orgType,DATA_MODULE[key]||key) && !moduleEnabled(session.orgType,key)) return 0;
  if (["admin","superadmin"].includes(session.role)) return 3;
  return session.role==="member" ? cleanPermissions(session.permissions)[DATA_MODULE[key]||key]||0 : 0;
}
export function mayView(session,key){
  if(["kilometrazaStanje","odrzavanjeStanje"].includes(key))return ["vozila","kilometraza","odrzavanjeVozila"].some(k=>level(session,k)>=1);
  return level(session,key)>=1;
}
export function mayViewYouth(session){return mayView(session,"podmladak")&&mayView(session,"clanovi")&&(session?.orgType==="youth"||mayView(session,"dogadaji"));}
export function mayEdit(session,key){return level(session,key)>=2;}
export function mayDelete(session,key){return level(session,key)>=3;}
// Potrebni PREGLEDI za cijelu postojeću radnu stranicu / siguran rad transakcija.
// Dodaju se samo nakon što administrator potvrdi prikazani popis.
export const DEPENDENCIES = {
  zadaci:["clanovi"], najamDoma:["kalendar"], preglediVozila:["vozila","inventar","clanovi"], qrOprema:["inventar"], popisOpreme:["inventar"], gorivo:["vozila","inventar","clanovi"], osobnaOprema:["clanovi","zaduzenja","inventar"], hidranti:["clanovi"],
  dogadaji:["clanovi","vozila","oprema","aktivnosti"],
  oprema:["dogadaji"], aktivnosti:["dogadaji"],
  vozila:["dogadaji","inventar","clanovi","kontrolnaKnjiga","zaduzenja"],
  kilometraza:["vozila"], odrzavanjeVozila:["vozila"], podmladak:["clanovi","dogadaji"],
  zaduzenja:["inventar","clanovi","vozila","kontrolnaKnjiga","posudbe"],
  posudbe:["inventar","clanovi","vozila","kontrolnaKnjiga","zaduzenja"],
  kontrolnaKnjiga:["inventar","clanovi","vozila","zaduzenja"],
  inventar:["vozila","clanovi","zaduzenja","kontrolnaKnjiga"],
  statistika:["dogadaji","clanovi","vozila","aktivnosti","kontrolnaKnjiga","inventar","zaduzenja","posudbe"],
  izvjestajiSjednica:["dogadaji","clanovi","vozila","aktivnosti","kontrolnaKnjiga","inventar","zaduzenja","posudbe","atesti"],
  lijecnicki:["clanovi"],
};
export const availableModules=type=>MODULES.filter(([key])=>moduleEnabled(type,key)).map(([key,label,path])=>[key,type==="youth"?YOUTH_LABELS[key]||label:label,path]);
export const availablePermissions=(permissions,type)=>Object.fromEntries(Object.entries(cleanPermissions(permissions)).map(([k,v])=>[k,moduleEnabled(type,k)?v:0]));
export const dependenciesFor=(key,type)=>type==="youth"&&key==="podmladak"?["clanovi"]:(DEPENDENCIES[key]||[]).filter(dep=>moduleEnabled(type,dep));
export function requiredViews(permissions,type) {
  const clean=availablePermissions(permissions,type), extra=new Set();
  for(const key of KEYS) {
    if(clean[key]>=2 || (["statistika","izvjestajiSjednica","kilometraza","odrzavanjeVozila","podmladak","najamDoma","preglediVozila","qrOprema","popisOpreme","gorivo","osobnaOprema","hidranti"].includes(key)&&clean[key]>=1)) {
      for(const dependency of dependenciesFor(key,type))if(clean[dependency]===0)extra.add(dependency);
    }
  }
  return [...extra];
}
export function withRequiredViews(permissions,type) {
  const clean=availablePermissions(permissions,type);
  for(const key of requiredViews(clean,type))clean[key]=1;
  return clean;
}
export function fullPage(session,key){
  return moduleEnabled(session?.orgType,key)&&dependenciesFor(key,session?.orgType).every(dep=>mayView(session,dep));
}
export function preset(name,type) {
  if(type==="youth"&&["mentor","leader","assistant"].includes(name))return availablePermissions({clanovi:name==="leader"?2:1,dogadaji:2,podmladak:name==="leader"?2:1,kalendar:name==="assistant"?1:2,statistika:1,izvjestajiSjednica:1,oglasnaPloca:name==="leader"?2:1},type);
  if(name==="viewer")return availablePermissions(Object.fromEntries(MODULES.map(([key])=>[key,1])),type);
  if(name==="secretary")return cleanPermissions({clanovi:1,lijecnicki:2});
  if(name==="operator")return cleanPermissions({dogadaji:2,vozila:2,zaduzenja:2,posudbe:2,kontrolnaKnjiga:2,kilometraza:2,odrzavanjeVozila:2});
  return cleanPermissions({});
}
