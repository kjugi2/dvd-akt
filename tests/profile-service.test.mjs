import test from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";

// Execute the actual profile service against a private, in-memory transaction double.
// This tests path selection, payloads, stale checks and receipt writes; rules are
// tested separately in profile-firestore.test.mjs against the emulator.
const mockFirestore=`
export const documents=new Map();
let number=0;
function ref(path){return {path,id:path.split('/').at(-1)};}
export function doc(base,...parts){return ref([base.path,...(parts.length?parts:['receipt-'+(++number)])].filter(Boolean).join('/'));}
export function collection(base,...parts){return ref([base.path,...parts].filter(Boolean).join('/'));}
export const serverTimestamp=()=>123;
export async function runTransaction(db,fn){
 const writes=[];
 const tx={get:async r=>({exists:()=>documents.has(r.path),data:()=>documents.get(r.path)}),
 set:(r,v)=>writes.push([r.path,v]),
 update:(r,v)=>writes.push([r.path,{...documents.get(r.path),...v}])};
 const result=await fn(tx);
 for(const [path,value] of writes)documents.set(path,value);
 return result;
}
`;
const bundle=await build({stdin:{contents:'export * from "./src/services/profile.js"; export {documents} from "firebase/firestore";',resolveDir:process.cwd()},bundle:true,format:"esm",platform:"node",write:false,plugins:[{name:"profile-transaction-double",setup(b){b.onResolve({filter:/^firebase\/firestore$/},()=>({path:"firestore",namespace:"test"}));b.onLoad({filter:/.*/,namespace:"test"},()=>({contents:mockFirestore,loader:"js"}));}}]});
const {documents,saveProfileContact,saveProfilePhoto}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].text).toString("base64"));
const photo="data:image/jpeg;base64,AAAA";
const session={active:true,orgId:"demo",clanId:"person",user:{uid:"member",email:"member@example.test"}};
test("SuperAdmin može prvi put dodati fotografiju, spremiti kontakte i ukloniti fotografiju bez članskog zapisa",async()=>{
 documents.clear();
 const superSession={active:true,isSuperAdmin:true,user:{uid:"super",email:"super@example.test"}};
 assert.equal(await saveProfilePhoto({},superSession,photo,""),true);
 assert.equal(await saveProfileContact({},superSession,{}, {telefon:"091",email:"contact@example.test",adresa:"Testna 1"}),true);
 assert.deepEqual(documents.get("superProfile/super"),{telefon:"091",email:"contact@example.test",adresa:"Testna 1",photo,updatedAt:123});
 await saveProfilePhoto({},superSession,"",photo);
 assert.equal(documents.get("superProfile/super").photo,"");
 assert.equal(documents.size,1);
});
test("Član sprema kontaktnu izmjenu iz postojećeg zapisa i fotografiju u svoj profil uz obavijest administratoru",async()=>{
 documents.clear();
 const path="orgs/demo/clanovi/person",old={ime:"Ana",telefon:"091",email:"old@example.test",adresa:"Testna 1",uloga:"Operativni"};
 documents.set(path,old);
 assert.equal(await saveProfileContact({},session,old,{...old,telefon:"099",uloga:"Admin"}),true);
 assert.equal(documents.get(path).telefon,"099");assert.equal(documents.get(path).uloga,"Operativni");
 await saveProfilePhoto({},session,photo,"");
 assert.equal(documents.get("orgs/demo/profileAvatars/member").photo,photo);
 const notices=[...documents].filter(([p])=>p.startsWith("orgs/demo/profileChanges/")).map(([,v])=>v);
 assert.deepEqual(notices.map(v=>v.fields),[["telefon"],["photo"]]);
 assert.ok(notices.every(v=>v.clanId==="person"&&v.actorUid==="member"));
 await assert.rejects(saveProfileContact({},session,old,{telefon:"098",email:old.email,adresa:old.adresa}),/promijenili/);
});
test("Nepovezani korisnički račun može postaviti fotografiju, ali ne može sam povezati ili uređivati tuđi članski zapis",async()=>{
 documents.clear();
 const unlinked={...session,clanId:null};
 assert.equal(await saveProfilePhoto({},unlinked,photo,""),true);
 assert.equal(documents.get("orgs/demo/profileAvatars/member").photo,photo);
 await assert.rejects(saveProfileContact({},unlinked,{}, {telefon:"091",email:"contact@example.test",adresa:"Testna 1"}),/nije povezan/);
 assert.equal(documents.has("orgs/demo/clanovi/person"),false);
});
