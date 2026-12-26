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
export const DATA_MODULE = {terminalPresence:"terminal",aktivnostiKategorije:"aktivnosti",skladiste:"zaduzenja",inventarBrojaci:"inventar",inventure:"inventar",kalendarOdazivi:"kalendar",kalendarStanje:"kalendar",pregledPredlosci:"preglediVozila",osobnaOpremaZapisi:"osobnaOprema",hidrantPregledi:"hidranti"};
export const COLLECTIONS = [...MODULES.filter(([id])=>!["statistika","podmladak","qrOprema","popisOpreme","terminal"].includes(id)).map(([id])=>id),"aktivnostiKategorije","skladiste","inventarBrojaci","inventure","kilometrazaStanje","odrzavanjeStanje","kalendarOdazivi","kalendarStanje","pregledPredlosci","osobnaOpremaZapisi","hidrantPregledi","postavkeIzvjestaja","profileChanges","terminalPresence","terminalLog"];
export function cleanPermissions(value={}) {
  return Object.fromEntries(KEYS.map(key=>[key,[0,1,2,3].includes(value?.[key])?value[key]:0]));
}
export function level(session,key) {
  if (!session || session.loading || session.active!==true) return 0;
  if (["admin","superadmin"].includes(session.role)) return 3;
  return session.role==="member" ? cleanPermissions(session.permissions)[DATA_MODULE[key]||key]||0 : 0;
}
export function mayView(session,key){
  if(["kilometrazaStanje","odrzavanjeStanje"].includes(key))return ["vozila","kilometraza","odrzavanjeVozila"].some(k=>level(session,k)>=1);
  return level(session,key)>=1;
}
export function mayViewYouth(session){return mayView(session,"podmladak")&&mayView(session,"clanovi")&&mayView(session,"dogadaji");}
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
export function requiredViews(permissions) {
  const clean=cleanPermissions(permissions), extra=new Set();
  for(const key of KEYS) {
    if(clean[key]>=2 || (["statistika","izvjestajiSjednica","kilometraza","odrzavanjeVozila","podmladak","najamDoma","preglediVozila","qrOprema","popisOpreme","gorivo","osobnaOprema","hidranti"].includes(key)&&clean[key]>=1)) {
      for(const dependency of DEPENDENCIES[key]||[])if(clean[dependency]===0)extra.add(dependency);
    }
  }
  return [...extra];
}
export function withRequiredViews(permissions) {
  const clean=cleanPermissions(permissions);
  for(const key of requiredViews(clean))clean[key]=1;
  return clean;
}
export function fullPage(session,key){
  return (DEPENDENCIES[key]||[]).every(dep=>mayView(session,dep));
}
export function preset(name) {
  if(name==="viewer")return cleanPermissions(Object.fromEntries(MODULES.map(([key])=>[key,1])));
  if(name==="secretary")return cleanPermissions({clanovi:1,lijecnicki:2});
  if(name==="operator")return cleanPermissions({dogadaji:2,vozila:2,zaduzenja:2,posudbe:2,kontrolnaKnjiga:2,kilometraza:2,odrzavanjeVozila:2});
  return cleanPermissions({});
}
