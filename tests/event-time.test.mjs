import test from "node:test";
import assert from "node:assert/strict";
import { clockText, onCalendarDay, setClock, timeAnchor, validClockPart } from "../src/pages/eventTimeUtils.js";

test("Odabir bilo koje minute, ne samo četvrt sata", () => {
  const date = new Date(2026, 11, 20, 10, 15);
  const exact = setClock(date, "13", "47");
  assert.equal(clockText(exact), "13:47");
  assert.equal(exact.getDate(), 20);
  assert.equal(clockText(date), "10:15");
  assert.equal(clockText(setClock(date, "0", "0")), "00:00");
  assert.equal(clockText(setClock(date, "23", "59")), "23:59");
});

test("Nevaljani sat i minuta se ne spremaju", () => {
  const date = new Date(2026, 11, 20);
  for (const [h, m] of [["24", "00"], ["10", "60"], ["", "15"], ["-1", "00"], ["10", "1.5"], ["abc", "00"]]) assert.equal(setClock(date, h, m), null);
  assert.equal(validClockPart("09", 23), true);
  assert.equal(setClock(null, "10", "00"), null);
});

test("Promjena datuma čuva prethodno vrijeme, kraj može biti sljedeći dan", () => {
  const start = new Date(2026, 11, 20, 23, 45, 12, 8);
  const day = new Date(2026, 11, 21);
  const moved = onCalendarDay(day, start);
  assert.equal(moved.getDate(), 21);
  assert.equal(clockText(moved), "23:45");
  assert.equal(moved.getSeconds(), 12);
  assert.equal(moved.getMilliseconds(), 8);
  const end = setClock(onCalendarDay(day, null, start), "00", "15");
  assert.ok(end > start);
  assert.equal(clockText(end), "00:15");
  assert.equal(clockText(onCalendarDay(new Date(2026, 11, 20), null, start)), "23:45");
  assert.equal(onCalendarDay(null, start), null);
});

test("Bez datuma koristi se vidljivi početni datum, a postojeći zapis ostaje netaknut", () => {
  const now = new Date(2026, 11, 20, 11, 42);
  const existing = new Date(2026, 11, 19, 9, 15, 23);
  assert.equal(+timeAnchor(null, existing, now), +existing);
  assert.equal(+timeAnchor(null, null, now), +now);
  assert.equal(+timeAnchor(existing, now), +existing);
  assert.notEqual(timeAnchor(existing, now), existing);
  assert.equal(+setClock(existing, "09", "15"), +existing);
});
