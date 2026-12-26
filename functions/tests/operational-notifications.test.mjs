import test from "node:test";
import assert from "node:assert/strict";
import {NOTICE_GROUPS,defaultRouting,normalizeRouting,selectedRecipient,dutyFlags,operationalChanges,deadlineChanges} from "../operationalNoticeUtils.js";
const account={active:true,email:"member@example.test"};
test("Zapovjednik prima sve, spremištar opremu i vozila; promjene primatelja ne ovise o imenu",()=>{
 for(const [type,,equipment] of NOTICE_GROUPS){
   const route=defaultRouting(type);
   assert.equal(selectedRecipient(route,account,{duznosti:["Zapovjednik"]}),true);
   assert.equal(selectedRecipient(route,account,{uloga:"Spremištar"}),equipment);
   assert.equal(selectedRecipient(route,account,{duznosti:["Zamjenik zapovjednika"]}),false);
   assert.equal(selectedRecipient(route,{...account,active:false},{duznosti:["Zapovjednik"]}),false);
 }
 assert.equal(dutyFlags({uloga:"Operativni · Spremištar"}).storekeeper,true);
 const custom=normalizeRouting("loans",{commander:false,storekeeper:false,accounts:["MEMBER@example.test","member@example.test"],push:false});
 assert.equal(custom.accounts.length,1);assert.equal(custom.push,false);
 assert.equal(selectedRecipient(custom,account,{}),true);
 assert.equal(selectedRecipient(custom,{...account,email:"other@example.test"},{duznosti:["Zapovjednik"]}),false);
});
test("Izlazak i povrat, kvar i popravak, bez ponavljanja pri nepovezanoj izmjeni",()=>{
 const start={operativniIzlasci:[{id:"trip",povratak:""}]};
 const end={operativniIzlasci:[{id:"trip",povratak:"2026-12-26T14:00"}]};
 assert.equal(operationalChanges("vozila","v",{},start)[0].title,"Evidentiran izlazak vozila");
 assert.equal(operationalChanges("vozila","v",start,end)[0].title,"Evidentiran povrat vozila");
 assert.deepEqual(operationalChanges("vozila","v",end,{...end,napomena:"x"}),[]);
 const fault={operativniKvarovi:[{id:"f",zatvorenDatum:""}]};
 assert.equal(operationalChanges("inventar","x",{},fault)[0].category,"equipmentFault");
 assert.equal(operationalChanges("inventar","x",fault,{operativniKvarovi:[{id:"f",zatvorenDatum:"2026-12-26"}]})[0].title,"Zatvoren kvar opreme");
 assert.equal(operationalChanges("posudbe","loan",null,{razduzenoDatum:""}).length,1);
 assert.equal(operationalChanges("posudbe","loan",null,{razduzenoDatum:"2026-12-26",izvornoZaduzenjeId:"x"})[0].title,"Evidentiran povrat posuđene opreme");
 assert.deepEqual(operationalChanges("posudbe","__firetrack_book_revision",null,{}),[]);
 assert.deepEqual(operationalChanges("operationalNoticeSettings","loans",null,{}),[]);
 assert.deepEqual(operationalChanges("dogadaji","x",{},null),[]);
});
test("Rokovi: upozorenje za zakašnjelu posudbu, bez vraćene opreme i bez nevaljanog datuma",()=>{
 const today="2026-12-26";
 assert.equal(deadlineChanges("posudbe","l",{planiraniPovrat:"2026-12-25"},today)[0].category,"loans");
 assert.deepEqual(deadlineChanges("posudbe","l",{planiraniPovrat:"2026-12-25",razduzenoDatum:today},today),[]);
 assert.deepEqual(deadlineChanges("clanovi","c",{lijecnicki:"2026-02-31"},today),[]);
 assert.equal(deadlineChanges("vozila","v",{registracijaVrijediDo:today},today)[0].category,"maintenance");
});
