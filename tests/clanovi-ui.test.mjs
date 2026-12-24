import test from "node:test";
import assert from "node:assert/strict";
import {
  memberForm, memberPayload, memberRequiredOk, normalizeSpecialties,
  normalizeMemberDate, formatMemberDate, medicalStatus, memberSummary,
  filterMembers, memberOptions,
} from "../src/pages/clanoviUtils.js";

test("Samo ime, prezime i uloga su obavezni", () => {
  const form = memberForm({ ime: " Ana ", prezime: " Horvat ", uloga: " Član " });
  assert.equal(memberRequiredOk(form), true);
  assert.deepEqual(memberPayload(form), {
    ime: "Ana", prezime: "Horvat", uloga: "Član", telefon: "", email: "", adresa: "",
    oib: "", cin: "", imeRoditelja: "", datumRodenja: "", lijecnicki: "", lijecnickiDatum: "", specijalnosti: [], duznosti: [],
  });
  assert.throws(() => memberPayload({ ...form, uloga: " " }));
  assert.throws(() => memberPayload({ ...form, prezime: "" }));
  assert.throws(() => memberPayload({ ...form, ime: "" }));
});

test("Stara i nova polja se zadržavaju pri uređivanju", () => {
  const original = {
    ime: "Ana", prezime: "Horvat", uloga: "Član", telefon: "0910000000",
    email: "ana@example.test", oib: "01234567890", datumRodenja: "2001-02-03",
    lijecnicki: "2027-01-03", cin: "Vatrogasac", specijalnosti: "prva pomoć; voditelj",
  };
  const form = memberForm(original);
  assert.equal(form.oib, "01234567890");
  assert.deepEqual(memberPayload(form, "Prva pomoć, vozač", original), {
    ...original, adresa: "", imeRoditelja: "", duznosti: [], lijecnickiDatum: "", specijalnosti: ["prva pomoć", "voditelj", "vozač"],
  });
  assert.deepEqual(normalizeSpecialties(["A", "B", "a", "", "C, D"]), ["A", "B", "C", "D"]);
  const legacy = { ...original, lijecnicki: "nepoznato" };
  assert.equal("lijecnicki" in memberPayload(memberForm(legacy), "", legacy), false);
});

test("Datumi se pravilno prikazuju bez pomicanja vremenske zone", () => {
  assert.equal(normalizeMemberDate("29. 2. 2024."), "2024-02-29");
  assert.equal(normalizeMemberDate("2025-02-29"), "");
  assert.equal(normalizeMemberDate(new Date(2026, 11, 20)), "2026-12-20");
  assert.equal(formatMemberDate("2026-12-20"), "20.12.2026.");
  assert.equal(formatMemberDate(""), "—");
});

test("Statusi liječničkog uključuju granice od 0, 1 i 30 dana", () => {
  const today = "2026-12-20";
  assert.equal(medicalStatus("2026-12-19", today).code, "expired");
  assert.deepEqual(medicalStatus(today, today), { code: "soon", label: "Istječe danas", days: 0 });
  assert.equal(medicalStatus("2026-12-21", today).label, "Istječe sutra");
  assert.equal(medicalStatus("2027-01-19", today).days, 30);
  assert.equal(medicalStatus("2027-01-19", today).code, "soon");
  assert.equal(medicalStatus("2027-01-20", today).code, "valid");
  assert.equal(medicalStatus("", today).code, "missing");
});

test("Pretraga, sortiranje i statusi odgovaraju evidenciji", () => {
  const members = [
    { id:"2", ime:"Ivo", prezime:"Žagar", uloga:"Član", cin:"Vatrogasac", lijecnicki:"2027-01-20", specijalnosti:["Vozač"] },
    { id:"1", ime:"Ana", prezime:"Đurić", uloga:"Član", cin:"Časnik", lijecnicki:"2026-12-21" },
    { id:"3", ime:"Marko", prezime:"Horvat", uloga:"Zapovjednik", lijecnicki:"2026-12-19" },
    { id:"4", ime:"Luka", prezime:"Marić", uloga:"Član" },
  ];
  const today = "2026-12-20";
  assert.deepEqual(memberSummary(members, today), { total:4, valid:1, soon:1, expired:1, missing:1 });
  assert.deepEqual(filterMembers(members, { search:"vozac zagar" }, today).map(m => m.id), ["2"]);
  assert.deepEqual(filterMembers(members, { search:"duric" }, today).map(m => m.id), ["1"]);
  assert.deepEqual(filterMembers(members, { role:"Član", rank:"Časnik", medical:"soon" }, today).map(m => m.id), ["1"]);
  assert.deepEqual(filterMembers(members, { medical:"missing" }, today).map(m => m.id), ["4"]);
  assert.deepEqual(filterMembers(members, {}, today).map(m => m.id), ["1","3","4","2"]);
  assert.deepEqual(memberOptions(members, "uloga"), ["Član","Zapovjednik"]);
});
