import {collection,doc,getDocFromServer,getDocsFromServer} from "firebase/firestore";
export const validIndex=(r,orgId)=>r?.orgId===orgId&&!!orgId&&typeof orgId==="string"&&!orgId.includes("/")&&r.active===true&&["admin","member"].includes(r.role);
export function membershipIndexes(legacy,scoped){
  const map=new Map();
  if(legacy?.orgId)map.set(legacy.orgId,legacy);
  for(const entry of scoped)map.set(entry.id,entry.data);
  return [...map].filter(([id,data])=>validIndex(data,id)).map(([id,data])=>({...data,orgId:id}));
}
export function confirmedMembership(index,member,org){
  return validIndex(index,index?.orgId)&&member?.active===true&&member.role===index.role&&
    !!org&&(org.status??"active")==="active";
}
export async function readOrgIndex(db,email,orgId){
  const scoped=await getDocFromServer(doc(db,"userIndex",email,"orgMemberships",orgId));
  return scoped.exists()?scoped.data():(await getDocFromServer(doc(db,"userIndex",email))).data();
}
export async function readMemberships(db,email){
  const [legacy,scoped]=await Promise.all([getDocFromServer(doc(db,"userIndex",email)),getDocsFromServer(collection(db,"userIndex",email,"orgMemberships"))]);
  const indexes=membershipIndexes(legacy.data(),scoped.docs.map(s=>({id:s.id,data:s.data()})));
  const rows=await Promise.all(indexes.map(async index=>{
    try{
      const [m,o]=await Promise.all([getDocFromServer(doc(db,"orgs",index.orgId,"members",email)),getDocFromServer(doc(db,"orgs",index.orgId))]);
      return confirmedMembership(index,m.data(),o.data())?{...index,orgName:o.data().name||index.orgId}:null;
    }catch(e){if(e.code==="permission-denied")return null;throw e;}
  }));
  return rows.filter(Boolean);
}
export function preferredMembership(memberships,preferred,legacy){
  return memberships.find(m=>m.orgId===preferred)?.orgId||memberships.find(m=>m.orgId===legacy)?.orgId||[...memberships].sort((a,b)=>a.orgName.localeCompare(b.orgName,"hr")||a.orgId.localeCompare(b.orgId))[0]?.orgId||null;
}
export function activeMembership(memberships,{requested,selected,chooser=false}={}){
  if(chooser)return null;
  return memberships.find(m=>m.orgId===requested)||memberships.find(m=>m.orgId===selected)||(memberships.length===1?memberships[0]:null)||null;
}
