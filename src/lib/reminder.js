/** The same day next month; the last day where that month is shorter. */
export function monthAfter(iso) {
  const from = new Date(iso);
  const out = new Date(from);
  out.setDate(1);
  out.setMonth(from.getMonth() + 1);
  out.setDate(Math.min(from.getDate(), new Date(out.getFullYear(), out.getMonth() + 1, 0).getDate()));
  return out;
}

const two = (n) => String(n).padStart(2, "0");
/** 2026-12-26, by this device's clock (toISOString would give the date in London). */
export const isoDay = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const day = (d) => isoDay(d).replaceAll("-", "");

/**
 * A calendar file with one reminder, at 10 in the morning wherever the person is.
 * Calendars sync and show on lock screens, so it doesn't mention skin, a place or a result.
 */
export function reminderFile(id, date, now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//SpotScope//Reminder//EN",
    "BEGIN:VEVENT",
    `UID:${id}-${day(date)}@spotscope`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${day(date)}T100000`,
    `DTEND:${day(date)}T101500`,
    "SUMMARY:SpotScope: take a new photo",
    "DESCRIPTION:Open SpotScope on the device you used last time.",
    "BEGIN:VALARM",
    "ACTION:DISPLAY",
    "DESCRIPTION:SpotScope: take a new photo",
    "TRIGGER:PT0M",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
