import assert from "node:assert/strict";
import { test } from "node:test";
import { monthAfter, reminderFile } from "../src/lib/reminder.js";

const ymd = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()];

test("a month later, or the last day of a shorter month", () => {
  assert.deepEqual(ymd(monthAfter("2026-12-26T12:00:00")), [2027, 1, 26]);
  assert.deepEqual(ymd(monthAfter("2027-01-31T12:00:00")), [2027, 2, 28]);
  assert.deepEqual(ymd(monthAfter("2028-01-30T12:00:00")), [2028, 2, 29]);
  assert.deepEqual(ymd(monthAfter("2027-02-28T12:00:00")), [2027, 3, 28]);
});

test("the calendar file is complete and says nothing private", () => {
  const text = reminderFile("smy3geahf", new Date(2027, 0, 26), new Date("2026-12-26T02:30:15.123Z"));
  assert.ok(text.startsWith("BEGIN:VCALENDAR\r\n") && text.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!/[^\r]\n/.test(text)); // calendars expect CRLF
  for (const line of ["DTSTAMP:20261226T023015Z", "DTSTART:20270126T100000", "UID:smy3geahf-20270126@spotscope"]) assert.ok(text.includes(`${line}\r\n`), line);
  assert.doesNotMatch(text, /\b(skin|mole|cancer|arm|chest|doctor|urgent)\b/i);
});
