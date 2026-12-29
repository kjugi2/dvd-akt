import {collection,query,where} from "firebase/firestore";
// Firestore pravila za podmladak traže eksplicitnu jednakost; ne filtrirati samo nakon čitanja.
export function scopedCollection(db,orgId,name,type){
  const ref=collection(db,"orgs",orgId,name);
  return scopedRef(ref,name,type);
}
export function scopedRef(ref,name,type){
  if(type==="youth"&&name==="dogadaji")return query(ref,where("vrstaDogadaja","==","youth"));
  if(type==="youth"&&name==="kalendar")return query(ref,where("group","==","youth"));
  return ref;
}
