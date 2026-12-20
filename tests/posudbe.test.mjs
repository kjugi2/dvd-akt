import test from "node:test";
import assert from "node:assert/strict";
import {prepareLoans,equipmentCatalog,allReservations,temporaryLoanStatus,loanTarget} from "../src/pages/evidencijaUtils.js";
const assets=[{id:"MP001",inv:"MP001",naziv:"Pila",kolicina:3,jedinica:"kom",status:"Na skladištu",stanje:"Ispravno"}];
const members=[{id:"c",ime:"Ana",prezime:"Test"}];
const form={target:"external",primateljNaziv:"DVD Test",kontakt:"Test",datumYMD:"2026-12-20",planiraniPovrat:"2026-12-23",rows:[{source:"inventory",itemId:"MP001",kolicina:2}]};
const catalog=(a=[],p=[],book="",id="")=>equipmentCatalog(assets,[],allReservations(a,p,book,id));
test("Privremena posudba vanjskom primatelju ima rok povrata; zaduženje ostaje druga vrsta zapisa",()=>{
 const [r]=prepareLoans(form,catalog(),members,[],null,true);
 assert.equal(loanTarget(r,members,[]),"DVD Test");
 assert.equal(r.planiraniPovrat,"2026-12-23");assert.equal(r.clanId,"");
 assert.throws(()=>prepareLoans(form,catalog(),members,[]),/vrstu/);
 assert.throws(()=>prepareLoans({...form,planiraniPovrat:"2026-12-19"},catalog(),members,[],null,true),/povrat/);
 assert.throws(()=>prepareLoans({...form,primateljNaziv:""},catalog(),members,[],null,true),/primatelja/);
 const [assignment]=prepareLoans({...form,target:"member",clanId:"c"},catalog(),members,[]);
 assert.equal(assignment.planiraniPovrat,undefined);
});
test("Obje knjige dijele količinu i povrat oslobađa rezervaciju",()=>{
 const assignment={id:"same",inventarId:"MP001",kolicina:1};
 const temporary={...assignment,kolicina:2,planiraniPovrat:"2026-12-23"};
 assert.equal(catalog([assignment],[temporary])[0].available,0);
 assert.equal(catalog([assignment],[temporary],"posudbe","same")[0].available,2);
 assert.equal(catalog([assignment],[temporary],"zaduzenja","same")[0].available,1);
 assert.equal(catalog([assignment],[{...temporary,razduzenoDatum:"2026-12-22"}])[0].available,2);
 assert.throws(()=>prepareLoans(form,catalog([assignment],[temporary]),members,[],null,true),/Nema dovoljno/);
 assert.equal(temporaryLoanStatus(temporary,"2026-12-23"),"active");
 assert.equal(temporaryLoanStatus(temporary,"2026-12-24"),"overdue");
 assert.equal(temporaryLoanStatus({...temporary,razduzenoDatum:"2026-12-22"},"2026-12-24"),"returned");
});
