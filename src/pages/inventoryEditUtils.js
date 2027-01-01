export const JEDINICE = ["kom", "par", "komplet", "m", "l", "kg"];
export const STANJA = ["Ispravno", "Za servis", "Neispravno", "Nije pregledano"];
export const STATUSI = ["U uporabi", "Na skladištu", "Zaduženo", "Na servisu", "Izvan uporabe", "Rashodovano"];
export const NACINI = ["Kupnja", "Donacija", "Prijenos", "Ostalo"];
export function validateInventoryDraft(draft,categories,locations,vehicles,original=null){
 const data=Object.fromEntries(Object.entries(draft).map(([key,value])=>[key,typeof value==="string"?value.trim():value]));
 if(!data.naziv||!(categories.includes(data.kategorija)||original?.id&&original.kategorija===data.kategorija)||!locations.includes(data.lokacija))throw Error("Unesi naziv i odaberi kategoriju i lokaciju.");
 if(data.lokacija==="Vozila"&&!vehicles.some(v=>v.id===data.voziloId))throw Error("Odaberi vozilo iz evidencije svojeg DVD-a.");
 if(data.lokacija!=="Vozila")data.voziloId="";
 if(data.kolicina===""||!Number.isFinite(Number(data.kolicina))||Number(data.kolicina)<0)throw Error("Količina mora biti broj jednak ili veći od nule.");
 data.kolicina=Number(data.kolicina);
 if(["kom","par","komplet"].includes(data.jedinica)&&!Number.isInteger(data.kolicina))throw Error("Za komade, parove i komplete upiši cijeli broj.");
 if(data.serijski&&(data.kolicina!==1||data.jedinica!=="kom"))throw Error("Oprema sa serijskim brojem evidentira se kao jedan komad.");
 if(data.cijena!==""&&data.cijena!=null){
  data.cijena=Number(data.cijena);
  if(!Number.isFinite(data.cijena)||data.cijena<0)throw Error("Nabavna cijena mora biti nenegativan broj.");
 }
 return data;
}
