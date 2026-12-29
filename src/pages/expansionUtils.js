import {isYouthMember} from "./clanoviUtils.js";
import {normalizeCalendarDate} from "./calendarDates.js";
import {validLocalDateTime} from "./operativaUtils.js";
import {memberName,assetLocation,activeLoan,loanQuantity} from "./evidencijaUtils.js";
import {defaultAttendance} from "./attendanceUtils.js";
import {descriptionPayload} from "./descriptionUtils.js";
export const NEW_MODULES=["kalendar","najamDoma","preglediVozila","qrOprema","popisOpreme","gorivo","osobnaOprema","hidranti"];
export const localDay=()=>normalizeCalendarDate(new Date());
export const text=(x,max=500)=>String(x??"").trim().slice(0,max);
export const required=(x,label,max=500)=>{const s=text(x,max);if(!s)throw Error("Upiši "+label+".");return s;};
export const numeric=(x,label,{optional=false,min=0,max=1e9,decimals=3}={})=>{
 const s=String(x??"").trim().replace(",",".");if(!s&&optional)return null;
 if(!new RegExp("^"+(min<0?"-?":"")+"\\d+"+(decimals?"(\\.\\d{1,"+decimals+"})?":"")+"$").test(s)||!Number.isFinite(Number(s))||Number(s)<min||Number(s)>max)throw Error("Provjeri "+label+".");
 return Number(s);
};
export const date=(v)=>{const s=normalizeCalendarDate(v);if(!s||s!==v)throw Error("Odaberi valjan datum.");return s;};
export const timeRange=(start,end)=>{if(!validLocalDateTime(start)||!validLocalDateTime(end)||end<=start)throw Error("Završetak mora biti nakon početka.");return {start,end};};
export const overlaps=(a,b)=>a.start<b.end&&a.end>b.start;
export const blocksHall=r=>r.usesHall===true&&["planned","confirmed","completed"].includes(r.status);
export const calendarConflict=(r,existing,id="")=>blocksHall(r)?(existing.find(s=>s.id!==id&&blocksHall(s)&&overlaps(r,s))||null):null;
export const CALENDAR_STATES={planned:"Planirano",request:"Upit",confirmed:"Potvrđeno",completed:"Završeno",cancelled:"Otkazano"};
export const RSVP={yes:"Dolazim",no:"Ne dolazim",maybe:"Možda"};
export const PLANNED_GROUPS=[["training","Vježba"],["activity","Ostala aktivnost"],["youth","Podmladak / mladež"]];
export function calendarPayload(form,kind){
 const range=timeRange(form.start,form.end);
 const rental=kind==="rental";
 const status=form.status|| (rental?"request":"planned");
 if(!(rental?["request","confirmed","completed","cancelled"]:["planned","cancelled"]).includes(status))throw Error("Odaberi status.");
 const pub={kind,title:rental?"Najam vatrogasnog doma":required(form.title,"naziv aktivnosti",180),...range,status,usesHall:rental||!!form.usesHall,location:rental||form.usesHall?"Vatrogasni dom":text(form.location,180),group:rental?"":PLANNED_GROUPS.some(([k])=>k===form.group)?form.group:"activity",description:rental?"":text(form.description,2000),leader:rental?"":text(form.leader,180),eventId:""};
 if(!rental)return {pub};
 const price=numeric(form.price,"cijenu",{optional:true,decimals:2}),advance=numeric(form.advance,"akontaciju",{optional:true,decimals:2}),deposit=numeric(form.deposit,"polog",{optional:true,decimals:2});
 if(price!=null&&advance!=null&&advance>price)throw Error("Akontacija ne može biti veća od najamnine.");
 const priv={name:required(form.name,"ime najmoprimca",180),phone:text(form.phone,60),email:text(form.email,180),purpose:text(form.purpose,180),priceCents:price===null?null:Math.round(price*100),advanceCents:advance===null?null:Math.round(advance*100),depositCents:deposit===null?null:Math.round(deposit*100),paid:!!form.paid,keysOut:!!form.keysOut,keysBack:!!form.keysBack,note:text(form.note,2000)};
 if(priv.keysBack&&!priv.keysOut)throw Error("Prvo evidentiraj predaju ključeva.");
 if(priv.paid&&price===null)throw Error("Za plaćeni najam evidentiraj cijenu.");
 return {pub,priv};
}
export function eventFromPlan(plan,form,people){
 if(plan.kind!=="activity"||plan.status!=="planned")throw Error("Aktivnost nije otvorena.");
 const {start,end}=timeRange(form.start,form.end);
 if(new Date(end)>new Date())throw Error("Evidentiraj tek završenu aktivnost.");
 const ids=[...new Set(form.memberIds||[])];if(ids.some(id=>!people.some(p=>p.id===id)))throw Error("Provjeri sudionike.");
 const a=new Date(start),b=new Date(end);
 return {naziv:plan.title,vrstaDogadaja:plan.group,vrstaDogadajaVersion:2,pocetak:a.toISOString(),kraj:b.toISOString(),lokacija:plan.location,aktivnostKategorijaId:"",aktivnostKategorijaNaziv:"",aktivnostId:"",aktivnostNaziv:plan.group==="training"?"Vježba":"",voditelj:plan.leader,...descriptionPayload(form.description??plan.description),clanovi:ids,clanoviPodmlatka:plan.group==="youth"?people.filter(p=>ids.includes(p.id)&&isYouthMember(p)).map(p=>p.id):[],clanSudjelovanje:defaultAttendance(null,ids,a,b,true),vozila:[],oprema:[],tip:plan.group==="training"?"Vježba":"",intervencijaFotoCount:0,calendarId:plan.id};
}
export const CHECK_STATUS={ok:"Ispravno",review:"Za provjeru",fault:"Neispravno",missing:"Nedostaje"};
export const CHECK_TYPES=["Dnevni","Tjedni","Mjesečni","Nakon intervencije","Izvanredni"];
export const CHECK_BASE=["Razina goriva","Razina vode (ako primjenjivo)","Svjetlosna signalizacija","Gume i vizualni pregled","Radio veza"];
export function checkItems(vehicle,assets,custom=CHECK_BASE){
 return [...custom.map((name,i)=>({key:"manual-"+i,label:name,assetId:"",expected:null,unit:""})),...assets.filter(a=>a.voziloId===vehicle.id&&a.lokacija==="Vozila"&&a.status!=="Rashodovano").map(a=>({key:"asset-"+a.id,label:a.inv+" · "+a.naziv,assetId:a.id,expected:Number(a.kolicina),unit:a.jedinica||"kom"}))];
}
export function checklistPayload(form,vehicle,items,people){
 const p=people.find(p=>p.id===form.memberId);if(!p)throw Error("Odaberi člana koji je pregledao vozilo.");
 if(!CHECK_TYPES.includes(form.type)||!items.length||items.length>150)throw Error("Provjeri kontrolnu listu.");
 return {vehicleId:vehicle.id,vehicleName:[vehicle.oznaka,vehicle.model].filter(Boolean).join(" · "),memberId:p.id,memberName:memberName(p),date:date(form.date),type:form.type,note:text(form.note,1000),photo:form.photo||null,items:items.map(i=>{const r=form.answers[i.key]||{};if(!(Object.hasOwn(CHECK_STATUS,r.status)))throw Error("Označi sve kontrolne stavke.");
   const actual=i.assetId?numeric(r.actual,"zatečenu količinu",{optional:true}):null;
   if(i.assetId&&actual===null)throw Error("Unesi zatečenu količinu.");
   if(i.assetId&&actual<i.expected&&r.status==="ok")throw Error("Označi manjak opreme.");
   return {...i,status:r.status,actual,note:text(r.note,280)};})};
}
export function checkDue(vehicle,records,interval,today=localDay()){
 const eligible=records.filter(r=>r.vehicleId===vehicle.id&&r.type!=="Nakon intervencije"&&r.type!=="Izvanredni").sort((a,b)=>b.date.localeCompare(a.date));
 if(!eligible.length)return {due:true,last:"",next:""};
 const d=new Date(eligible[0].date+"T12:00:00");d.setDate(d.getDate()+interval);
 const next=normalizeCalendarDate(d);return {due:next<=today,last:eligible[0].date,next};
}
export const FUEL_TYPES=["Dizel","Benzin","Mješavina","AdBlue","Ostalo"];
export function fuelPayload(form,vehicles,assets,people){
 const target=(form.kind==="vehicle"?vehicles:assets).find(x=>x.id===form.targetId),person=people.find(x=>x.id===form.memberId);
 if(!target||!person||!["vehicle","equipment"].includes(form.kind)||!FUEL_TYPES.includes(form.type))throw Error("Odaberi primatelja, člana i vrstu goriva.");
 const liters=numeric(form.liters,"količinu goriva",{min:.001,max:50000});
 const price=numeric(form.price,"cijenu",{optional:true,max:100,decimals:3});
 return {date:date(form.date),kind:form.kind,targetId:target.id,targetName:form.kind==="vehicle"?[target.oznaka,target.model].filter(Boolean).join(" · "):[target.inv,target.naziv].join(" · "),memberId:person.id,memberName:memberName(person),type:form.type,liters,price,costCents:price===null?null:Math.round(liters*price*100),km:form.kind==="vehicle"?numeric(form.km,"kilometražu",{optional:true,decimals:0,max:9999999}):null,hours:form.kind==="equipment"?numeric(form.hours,"radne sate",{optional:true}):null,full:form.kind==="vehicle"&&!!form.full,note:text(form.note,1000),receipt:form.receipt||null};
}
export function fuelSummary(rows){
 return {liters:rows.reduce((s,r)=>s+r.liters,0),costCents:rows.reduce((s,r)=>s+(r.costCents||0),0),withoutPrice:rows.filter(r=>r.costCents==null).length,count:rows.length};
}
export function fuelConsumption(rows){
 // Samo između dva puna punjenja, uključujući djelomična točenja; različiti energenti se ne miješaju.
 const ordered=rows.filter(r=>r.kind==="vehicle"&&["Dizel","Benzin"].includes(r.type)).sort((a,b)=>a.date.localeCompare(b.date)||(a.km??-1)-(b.km??-1));
 let first=null,liters=0,totalKm=0,totalLiters=0;
 for(const r of ordered){
   if(r.km==null){first=null;liters=0;continue;}
   if(first&&(r.km<first.km||r.type!==first.type)){first=null;liters=0;}
   if(first)liters+=r.liters;
   if(r.full){if(first&&r.km>first.km){totalKm+=r.km-first.km;totalLiters+=liters;}first=r;liters=0;}
 }
 return totalKm?100*totalLiters/totalKm:null;
}
export function protectiveAssignments(member,assignments,assets){
 return assignments.filter(r=>r.clanId===member.id&&activeLoan(r)).filter(r=>assets.find(a=>a.id===r.inventarId)?.kategorija==="Osobna zaštitna oprema").map(r=>({...r,asset:assets.find(a=>a.id===r.inventarId),quantity:loanQuantity(r)}));
}
export const HYDRANT_TYPES=["Nadzemni","Podzemni","Ostalo"];
export const HYDRANT_STATES=["Ispravan","Za provjeru","Neispravan","Nije pregledan"];
export function hydrantPayload(form){
 if(!HYDRANT_TYPES.includes(form.type))throw Error("Odaberi vrstu hidranta.");
 return {name:required(form.name,"oznaku / naziv hidranta",120),address:text(form.address,250),type:form.type,lat:numeric(form.lat,"geografsku širinu",{min:-85,max:85,decimals:7}),lng:numeric(form.lng,"geografsku dužinu",{min:-180,max:180,decimals:7}),note:text(form.note,1000),photo:form.photo||null};
}
export function hydrantInspection(form,hydrant,people){
 const person=people.find(x=>x.id===form.memberId);
 if(!person||!HYDRANT_STATES.includes(form.status))throw Error("Odaberi osobu i stanje.");
 const day=date(form.date),next=form.nextDate?date(form.nextDate):"";
 if(next&&next<day)throw Error("Sljedeći pregled ne može biti prije pregleda.");
 return {hydrantId:hydrant.id,hydrantName:hydrant.name,memberId:person.id,memberName:memberName(person),date:day,nextDate:next,status:form.status,pressure:numeric(form.pressure,"tlak (bar)",{optional:true,max:100}),flow:numeric(form.flow,"protok (l/min)",{optional:true,max:100000}),note:text(form.note,1000),photo:form.photo||null};
}
export const latestHydrantInspection=(id,rows)=>rows.filter(r=>r.hydrantId===id).sort((a,b)=>b.date.localeCompare(a.date)||(b.createdAt?.seconds||0)-(a.createdAt?.seconds||0))[0]||null;
export const mapLimit=v=>Math.max(-85,Math.min(85,v));
export function mapPoint(lat,lng,z){const n=256*2**z,phi=mapLimit(lat)*Math.PI/180;return {x:(lng+180)/360*n,y:(1-Math.asinh(Math.tan(phi))/Math.PI)/2*n};}
export function mapLatLng(x,y,z){const n=256*2**z;return {lat:mapLimit(Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI),lng:((x/n*360%360+360)%360)-180};}
