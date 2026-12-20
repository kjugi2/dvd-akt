// Dozvola se odnosi na račun za prijavu, ne na vatrogasnu dužnost.
export const MODULES = [
  ["dogadaji","Događaji","/dogadaji"],
  ["oprema","Događaji – oprema","/dogadaji-oprema"],
  ["aktivnosti","Događaji – popis aktivnosti","/dogadaji-aktivnosti"],
  ["statistika","Statistika","/statistika"],
  ["clanovi","Članovi","/clanovi"],
  ["vozila","Vozila","/vozila"],
  ["zaduzenja","Knjiga zaduženja","/knjiga-zaduzenja"],
  ["posudbe","Posudba opreme","/posudbe"],
  ["kontrolnaKnjiga","Kontrolna knjiga opreme","/kontrolna-knjiga"],
  ["inventar","Inventura","/inventura"],
  ["atesti","Pregled opreme – atesti","/atesti"],
  ["izvjestajiSjednica","Izvještaji","/izvjestaji-sjednica"],
];
export const LEVELS = ["Bez pristupa","Pregled","Unos i uređivanje","Unos, uređivanje i brisanje"];
export const LABELS = Object.fromEntries([...MODULES.map(([id,label])=>[id,label]),["lijecnicki","Uređivanje liječničkih"]]);
export const KEYS = [...MODULES.map(([id])=>id),"lijecnicki"];
export const DATA_MODULE = {aktivnostiKategorije:"aktivnosti",skladiste:"zaduzenja",inventarBrojaci:"inventar",inventure:"inventar"};
export const COLLECTIONS = [...MODULES.filter(([id])=>id!=="statistika").map(([id])=>id),"aktivnostiKategorije","skladiste","inventarBrojaci","inventure"];
export function cleanPermissions(value={}) {
  return Object.fromEntries(KEYS.map(key=>[key,[0,1,2,3].includes(value?.[key])?value[key]:0]));
}
export function level(session,key) {
  if (!session || session.loading || session.active!==true) return 0;
  if (["admin","superadmin"].includes(session.role)) return 3;
  return session.role==="member" ? cleanPermissions(session.permissions)[DATA_MODULE[key]||key]||0 : 0;
}
export function mayView(session,key){return level(session,key)>=1;}
export function mayViewYouth(session){return mayView(session,"clanovi")&&mayView(session,"dogadaji");}
export function mayEdit(session,key){return level(session,key)>=2;}
export function mayDelete(session,key){return level(session,key)>=3;}
// Potrebni PREGLEDI za cijelu postojeću radnu stranicu / siguran rad transakcija.
// Dodaju se samo nakon što administrator potvrdi prikazani popis.
export const DEPENDENCIES = {
  dogadaji:["clanovi","vozila","oprema","aktivnosti"],
  oprema:["dogadaji"], aktivnosti:["dogadaji"],
  vozila:["dogadaji","inventar","clanovi","kontrolnaKnjiga","zaduzenja"],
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
    if(clean[key]>=2 || (["statistika","izvjestajiSjednica"].includes(key)&&clean[key]>=1)) {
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
  if(name==="operator")return cleanPermissions({dogadaji:2,vozila:2,zaduzenja:2,posudbe:2,kontrolnaKnjiga:2});
  return cleanPermissions({});
}
