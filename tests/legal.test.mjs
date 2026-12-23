import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {LEGAL_ACCEPTANCE_REQUIRED,LEGAL_VERSION,PROVIDER,TERMS,PRIVACY,DPA} from "../src/legal/documents.js";
import {canAccept,validReceipt,receiptPath} from "../src/legal/acceptance.js";
test("Dvije odvojene obvezne potvrde, zapis vezan uz račun i verziju",()=>{
 assert.equal(canAccept(true,false),false);
 assert.equal(canAccept(false,true),false);
 assert.equal(canAccept(true,true),true);
 assert.equal(validReceipt({version:LEGAL_VERSION,termsAccepted:true,privacyRead:true,acceptedAt:1}),true);
 assert.equal(validReceipt({version:"old",termsAccepted:true,privacyRead:true,acceptedAt:1}),false);
 assert.equal(validReceipt({version:LEGAL_VERSION,termsAccepted:true,privacyRead:true}),false);
 assert.deepEqual(receiptPath("uid"),["legalAcceptances","uid","versions",LEGAL_VERSION]);
});
test("Javni dokumenti, obavezne potvrde kod registracije i zaštitna provjera nakon bilo kojeg načina prijave",()=>{
 const read=p=>readFileSync(p,"utf8");
 for(const route of ["/privatnost","/uvjeti-koristenja","/ugovor-obrada-podataka"])assert.ok(read("src/App.jsx").includes('path="'+route+'"'));
 assert.match(read("src/components/AuthGate.jsx"),/<LegalGate key=\{user.uid\}/);
 assert.match(read("src/pages/Registracija.jsx"),/recordAcceptance\(db,cred.user.uid,terms,privacy\)/);
 assert.match(read("firestore.rules"),new RegExp("version == '"+LEGAL_VERSION+"'"));
 assert.equal(PROVIDER.email,"firetrack@ktech.hr");
 assert.ok(TERMS.sections.some(([t,p])=>p.join(" ").includes("krajnju nepažnju")));
 assert.ok(PRIVACY.sections.length>5&&DPA.sections.length>5);
});

test("Pravni dokumenti i visoki obrasci imaju vlastito pomicanje, a PDF ostaje neograničen",()=>{
 const css=readFileSync("src/pages/LegalUI.css","utf8");
 const legal=css.match(/\.ft-legal-page\{([^}]+)\}/)[1];
 assert.match(legal,/height:100dvh/);
 assert.match(legal,/overflow-y:auto/);
 assert.match(legal,/overflow-x:hidden/);
 assert.match(css,/@media print[\s\S]*\.ft-legal-page\{height:auto!important;min-height:0!important;overflow:visible!important/);
 const login=readFileSync("src/pages/prijava.css","utf8");
 assert.match(login,/\.login-screen\{[^}]*height:100dvh;min-height:0;[^}]*overflow-y:auto/);
 assert.match(login,/\.login-screen \.login-card\{[^}]*flex-shrink:0;margin-block:auto/);
 assert.match(readFileSync("src/pages/LegalPage.jsx","utf8"),/key=\{kind\} className="ft-legal-page"/);
});

test("Nacrt je javan, ne zahtijeva prihvaćanje i ne blokira prijavu ili registraciju",()=>{
 assert.equal(LEGAL_ACCEPTANCE_REQUIRED,false);
 assert.match(LEGAL_VERSION,/nacrt/);
 const auth=readFileSync("src/components/AuthGate.jsx","utf8");
 assert.match(auth,/if \(!LEGAL_ACCEPTANCE_REQUIRED\) return children;/);
 const registration=readFileSync("src/pages/Registracija.jsx","utf8");
 assert.match(registration,/if\(LEGAL_ACCEPTANCE_REQUIRED&&!canAccept/);
 assert.match(registration,/if\(LEGAL_ACCEPTANCE_REQUIRED\)\{\s*try\{await recordAcceptance/);
 assert.match(registration,/\{LEGAL_ACCEPTANCE_REQUIRED&&<LegalChecks/);
 assert.match(registration,/disabled=\{loading\|\|\(LEGAL_ACCEPTANCE_REQUIRED&&!canAccept/);
});
