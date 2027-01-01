import test from "node:test";
import assert from "node:assert/strict";
import {equipmentNameCatalog,matchEquipmentNames,inferredEquipmentCategory,updateEquipmentName,normalizeEquipmentName} from "../src/pages/inventoryNameSuggestions.js";
const categories=["Armature","Cijevi","Alati","Ostala oprema"];
const assets=[
 {id:"1",naziv:"Cijev tlačna C",kategorija:"Cijevi",voziloId:"navalno",inv:"C001",kolicina:8},
 {id:"2",naziv:"Cijev tlačna C",kategorija:"Cijevi",voziloId:"ac",inv:"C002",kolicina:1},
 {id:"3",naziv:"cijev tlacna c",kategorija:"Cijevi",lokacija:"Spremište"},
 {id:"4",naziv:"Cijev tlačna B",kategorija:"Cijevi"},
 {id:"5",naziv:"Usisna cijev",kategorija:"Cijevi"},
 {id:"6",naziv:"Tlačna mlaznica",kategorija:"Armature"},
 {id:"7",naziv:"Cijevni ključ",kategorija:"Alati"},
 {id:"8",naziv:"",kategorija:"Alati"}
];
test("Iz cijelog DVD-a predlaže poznate nazive; duplikate spaja i češće korištene prikazuje prve",()=>{
 const catalog=equipmentNameCatalog(assets,categories);
 const found=matchEquipmentNames(catalog,"CIJ");
 assert.deepEqual(found.map(r=>r.name),["Cijev tlačna C","Cijev tlačna B","Cijevni ključ","Usisna cijev"]);
 assert.equal(found[0].count,3);
 assert.deepEqual(Object.keys(found[0]).sort(),["category","count","name","normalized","rank"]);
 assert.deepEqual(matchEquipmentNames(catalog,"tlacna cij").map(r=>r.name),["Cijev tlačna C","Cijev tlačna B"]);
 assert.equal(normalizeEquipmentName("  CIJEV  TLAČNA Đ  "),"cijev tlacna d");
 assert.deepEqual(matchEquipmentNames(catalog,"c"),[]);
 assert.deepEqual(matchEquipmentNames(catalog,""),[]);
});
test("Kategoriju predlaže za jednoznačne podudarnosti, ne za nejasne nazive",()=>{
 const catalog=equipmentNameCatalog(assets,categories);
 assert.equal(inferredEquipmentCategory(catalog,"Cijev tla"),"Cijevi");
 assert.equal(inferredEquipmentCategory(catalog,"cijev tlacna c"),"Cijevi");
 assert.equal(inferredEquipmentCategory(catalog,"cij"),"");
 assert.equal(inferredEquipmentCategory(catalog,"novo"),"");
 const ambiguous=equipmentNameCatalog([...assets,{naziv:"Cijev tlačna C",kategorija:"Alati"}],categories);
 assert.equal(inferredEquipmentCategory(ambiguous,"Cijev tlačna C"),"");
 assert.equal(matchEquipmentNames(ambiguous,"Cijev tlačna C").filter(r=>r.rank===0).length,2);
});
test("Odabirom se kopiraju samo naziv i kategorija, ne količina, ID, inventarni broj, stanje ili lokacija",()=>{
 const catalog=equipmentNameCatalog(assets,categories);
 const draft={naziv:"cij",kategorija:"Ostala oprema",kolicina:1,numberMode:"later",numberInput:"",lokacija:"Vozila",voziloId:"kombi",podlokacija:"Boks 1",serijski:"",stanje:"Nije pregledano"};
 const option=matchEquipmentNames(catalog,"cij")[0];
 assert.deepEqual(updateEquipmentName(draft,option.name,catalog,false,option),{...draft,naziv:"Cijev tlačna C",kategorija:"Cijevi"});
 assert.deepEqual(updateEquipmentName(draft,"cijev tla",catalog),{...draft,naziv:"cijev tla",kategorija:"Cijevi"});
 assert.equal(updateEquipmentName({...draft,kategorija:"Alati"},"cijev tla",catalog,true).kategorija,"Alati");
 assert.equal(updateEquipmentName({...draft,kategorija:"Cijevi"},"nov naziv",catalog).kategorija,"Ostala oprema");
});
test("Novi unos odmah postaje izvor prijedloga, a prazan inventar drugog DVD-a nema tuđih naziva",()=>{
 const empty=equipmentNameCatalog([],categories);
 assert.equal(inferredEquipmentCategory(empty,"cij"),"");
 const learned=equipmentNameCatalog([{naziv:"Cijev tlačna C",kategorija:"Cijevi"}],categories);
 assert.equal(inferredEquipmentCategory(learned,"cij"),"Cijevi");
 assert.equal(matchEquipmentNames(learned,"cij")[0].name,"Cijev tlačna C");
 assert.deepEqual(matchEquipmentNames(empty,"cij"),[]);
});
