import {useEffect,useState} from "react";
import {collection,onSnapshot} from "firebase/firestore";
import {db} from "../lib/firebase";

// Stranice montiraju zasebnu radnu zonu s ključem orgId: stari rezultati ne mogu prijeći u drugi DVD.
export default function useBookData(orgId,names){
  const key=names.join("|");
  const [state,setState]=useState({});
  useEffect(()=>{
    if(!orgId)return;
    let active=true;
    setState({});
    const unsubs=key.split("|").map(name=>onSnapshot(collection(db,"orgs",orgId,name),snap=>{
      if(active)setState(prev=>({...prev,[name]:{rows:snap.docs.map(d=>({...d.data(),id:d.id})),ready:true,error:""}}));
    },()=>{
      if(active)setState(prev=>({...prev,[name]:{rows:prev[name]?.rows||[],ready:false,error:"Podaci nisu dostupni: "+name}}));
    }));
    return()=>{active=false;unsubs.forEach(stop=>stop());};
  },[orgId,key]);
  return {data:Object.fromEntries(names.map(name=>[name,state[name]?.rows||[]])),readyBy:Object.fromEntries(names.map(name=>[name,!!state[name]?.ready])),ready:names.every(name=>state[name]?.ready),error:names.map(name=>state[name]?.error).filter(Boolean).join(" • ")};
}
