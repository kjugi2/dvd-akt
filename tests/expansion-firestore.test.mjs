import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {doc,getDoc,setDoc,serverTimestamp} from "firebase/firestore";
import {createExpansionService} from "../src/services/expansion.js";
import {calendarPayload,hydrantPayload,hydrantInspection,fuelPayload} from "../src/pages/expansionUtils.js";
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules:readFileSync("firestore.rules","utf8")}});
const ref=(db,col,id,org="a")=>doc(db,"orgs",org,col,id);
const auth=id=>env.authenticatedContext(id,{email:id+"@example.test",email_verified:true}).firestore();
const people=[{id:"p",ime:"A",prezime:"Test"}],cars=[{id:"v",oznaka:"V1",model:"MAN"}];
try {
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();
  for(const org of ["a","b"])await setDoc(doc(db,"orgs",org),{status:"active"});
  for(const [id,org,role,permissions] of [["admin","a","admin",{}],["viewer","a","member",{kalendar:1,hidranti:1}],["outsider","b","admin",{}],["rent","a","member",{najamDoma:2,kalendar:1}],["none","a","member",{}]]){
   const common={email:id+"@example.test",fullName:id,role,active:true};
   await setDoc(doc(db,"userIndex",common.email),{...common,orgId:org});
   await setDoc(ref(db,"members",common.email,org),{...common,permissions,clanId:"p"});
  }
  await setDoc(ref(db,"clanovi","p"),people[0]);await setDoc(ref(db,"vozila","v"),cars[0]);
 });
 const admin=auth("admin"),viewer=auth("viewer"),outside=auth("outsider"),rent=auth("rent"),none=auth("none");
 const s=createExpansionService(admin),r=createExpansionService(rent),v=createExpansionService(viewer);
 const rental=calendarPayload({name:"Privatni kontakt",start:"2027-01-02T10:00",end:"2027-01-02T12:00",status:"confirmed",price:100},"rental");
 const rid=await assertSucceeds(r.saveCalendar("a","rent",null,"rental",rental));
 assert.equal((await assertSucceeds(getDoc(ref(viewer,"kalendar",rid)))).data().name,undefined);
 await assertFails(getDoc(ref(viewer,"najamDoma",rid)));await assertFails(getDoc(ref(outside,"najamDoma",rid)));
 await assertSucceeds(getDoc(ref(rent,"najamDoma",rid)));
 const plan=calendarPayload({title:"Vježba",start:"2027-01-02T11:00",end:"2027-01-02T13:00",usesHall:true},"activity");
 await assert.rejects(s.saveCalendar("a","admin",null,"activity",plan),/zauzet/);
 const planned=calendarPayload({title:"Vježba",start:"2027-01-02T12:00",end:"2027-01-02T13:00",usesHall:true},"activity");
 const pid=await assertSucceeds(s.saveCalendar("a","admin",null,"activity",planned));
 await assertSucceeds(v.rsvp("a",{id:pid},"p","yes","viewer"));
 await assertFails(v.rsvp("a",{id:pid},"forged","yes","viewer"));
 await assertFails(setDoc(ref(viewer,"kalendar","forged"),{...planned.pub,createdBy:"viewer",updatedBy:"viewer",createdAt:serverTimestamp(),updatedAt:serverTimestamp()}));
 await assertFails(getDoc(ref(none,"kalendar",pid)));
 const h=hydrantPayload({name:"H1",type:"Nadzemni",lat:"46.1",lng:"15.9"});
 const hid=await assertSucceeds(s.save("a","hidranti",h,"admin"));
 await assertSucceeds(getDoc(ref(viewer,"hidranti",hid)));await assertFails(getDoc(ref(outside,"hidranti",hid)));
 await assertFails(v.save("a","hidranti",h,"viewer"));
 await assertSucceeds(s.save("a","hidrantPregledi",hydrantInspection({memberId:"p",status:"Ispravan",date:"2026-12-01",pressure:"3",flow:"600"},{...h,id:hid},people),"admin"));
 const f=fuelPayload({memberId:"p",kind:"vehicle",targetId:"v",type:"Dizel",date:"2026-12-01",liters:50,price:1.55,km:1000,full:true},cars,[],people);
 const fid=await assertSucceeds(s.save("a","gorivo",f,"admin"));await assertFails(getDoc(ref(viewer,"gorivo",fid)));
 await assertFails(s.save("a","gorivo",{...f,targetId:"missing"},"admin"));
 const past=await s.saveCalendar("a","admin",null,"activity",calendarPayload({title:"Stara vježba",start:"2026-01-02T10:00",end:"2026-01-02T11:00",usesHall:false,group:"training"},"activity"));
 const snap=await getDoc(ref(admin,"kalendar",past)),old={...snap.data(),id:past};
 const eid=await assertSucceeds(s.convertCalendar("a","admin",old,{start:old.start,end:old.end,memberIds:["p"]},people));
 assert.equal((await getDoc(ref(admin,"dogadaji",eid))).data().calendarId,past);
 await assert.rejects(s.convertCalendar("a","admin",old,{start:old.start,end:old.end,memberIds:["p"]},people));
 const d=calendarPayload({name:"Istodobno",start:"2027-01-03T10:00",end:"2027-01-03T12:00",status:"confirmed"},"rental");
 const concurrent=await Promise.allSettled([r.saveCalendar("a","rent",null,"rental",d),s.saveCalendar("a","admin",null,"rental",d)]);
 assert.equal(concurrent.filter(x=>x.status==="fulfilled").length,1);
 await assertSucceeds(s.save("a","pregledPredlosci",{vehicleId:"v",interval:7,custom:["Gume"]},"admin",null,"v"));
 await assertSucceeds(s.save("a","preglediVozila",{vehicleId:"v",vehicleName:"MAN",memberId:"p",memberName:"Test",date:"2026-12-01",type:"Tjedni",note:"",items:[{key:"manual-0",label:"Gume",status:"ok"}],photo:null},"admin"));
 await assertSucceeds(s.save("a","osobnaOprema",{memberId:"p",suit:"L",boots:"43",gloves:"9",helmet:"",note:""},"admin",null,"p"));
 console.log("PROLAZ: kalendar, privatnost najma, odazivi, pretvorba, hidranti, gorivo i odvojene dozvole.");
}finally{await env.cleanup();}
