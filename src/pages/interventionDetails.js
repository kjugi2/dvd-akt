export const EXTINGUISHING_FIELDS=[["vodaL","Voda","l"],["pjeniloL","Pjenilo","l"],["prahKg","Prah","kg"],["co2Kg","CO₂","kg"]];
export const INTERVENTION_TEXT_FIELDS=[["ostalaSredstva","Ostala sredstva za gašenje"],["drugePostrojbe","Druge vatrogasne postrojbe"],["zurneSluzbe","Žurne službe"]];
export function interventionDetailsDraft(data={}){
  return Object.fromEntries([...EXTINGUISHING_FIELDS,...INTERVENTION_TEXT_FIELDS].map(([key])=>[key,String(data?.[key]??"")]));
}
export function normalizeInterventionDetails(draft){
  const result={};
  for(const [key,label] of EXTINGUISHING_FIELDS){
    const raw=String(draft[key]??"").trim().replace(",",".");
    if(!raw){result[key]=null;continue;}
    const amount=Number(raw);
    if(!/^\d+(\.\d{1,3})?$/.test(raw)||!Number.isFinite(amount)||amount>1e9)throw Error(label+": upiši nenegativnu količinu (do tri decimalna mjesta).");
    result[key]=amount;
  }
  for(const [key,label] of INTERVENTION_TEXT_FIELDS){
    const value=String(draft[key]??"").trim();
    if(value.length>3000)throw Error(label+": najviše 3000 znakova.");
    result[key]=value;
  }
  return result;
}
export function interventionDetailRows(data){
  return [...EXTINGUISHING_FIELDS.map(([key,label,unit])=>[label,typeof data?.[key]==="number"?data[key].toLocaleString("hr-HR",{maximumFractionDigits:3})+" "+unit:"Nije evidentirano"]),...INTERVENTION_TEXT_FIELDS.map(([key,label])=>[label,data?.[key]||"Nije evidentirano"])];
}
