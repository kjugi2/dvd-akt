import {readFileSync} from "node:fs";
import {initializeTestEnvironment,assertFails,assertSucceeds} from "@firebase/rules-unit-testing";
import {doc,getDoc,setDoc,updateDoc,deleteDoc,serverTimestamp,Timestamp} from "firebase/firestore";
import {recordAcceptance,readAcceptance,receiptPath} from "../src/legal/acceptance.js";
import {LEGAL_VERSION} from "../src/legal/documents.js";
import assert from "node:assert/strict";
const env=await initializeTestEnvironment({projectId:"demo-firetrack",firestore:{host:"127.0.0.1",port:8085,rules:readFileSync("firestore.rules","utf8")}});
const db=env.authenticatedContext("first",{email:"first@example.test",email_verified:false}).firestore();
const other=env.authenticatedContext("second",{email:"second@example.test",email_verified:true}).firestore();
const anon=env.unauthenticatedContext().firestore();
const ref=(client,uid="first",version=LEGAL_VERSION)=>doc(client,...receiptPath(uid,version));
try{
 await env.clearFirestore();
 assert.equal(await readAcceptance(db,"first"),false);
 await assertFails(setDoc(ref(db),{version:LEGAL_VERSION,termsAccepted:false,privacyRead:true,acceptedAt:serverTimestamp()}));
 await assertFails(setDoc(ref(db),{version:LEGAL_VERSION,termsAccepted:true,privacyRead:true,acceptedAt:Timestamp.fromMillis(0)}));
 await assertFails(setDoc(ref(db,"first","old"),{version:"old",termsAccepted:true,privacyRead:true,acceptedAt:serverTimestamp()}));
 await assertFails(setDoc(ref(other),{version:LEGAL_VERSION,termsAccepted:true,privacyRead:true,acceptedAt:serverTimestamp()}));
 await assertSucceeds(recordAcceptance(db,"first",true,true));
 assert.equal(await readAcceptance(db,"first"),true);
 const original=(await getDoc(ref(db))).data().acceptedAt;
 await assertSucceeds(recordAcceptance(db,"first",true,true));
 assert.equal((await getDoc(ref(db))).data().acceptedAt.isEqual(original),true);
 await assertFails(updateDoc(ref(db),{acceptedAt:serverTimestamp()}));
 await assertFails(deleteDoc(ref(db)));
 await assertFails(getDoc(ref(other)));
 await assertFails(getDoc(ref(anon)));
 console.log("PROLAZ: zapis uvjeta je privatan, nepromjenjiv, vremenski potvrđen i vezan uz verziju.");
}finally{await env.cleanup();}
