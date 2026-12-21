// Streamer.bot can include more fractional digits than JavaScript Date accepts.
const iso = /^(\d{4})-(\d{2})(?:-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(Z|[+-]\d{2}:\d{2})?)?)?$/i;
let lastFormatter;
let lastZone;

function inZone(instant, zone) {
  // Handle fixed offsets even in OBS browsers without Intl offset identifiers.
  const fixed = /^(?:UTC)?([+-])(\d{1,2})(?::?(\d{2}))?$/i.exec(zone);
  if (fixed) {
    const hours = Number(fixed[2]);
    const minutes = Number(fixed[3] ?? 0);
    if (hours > 23 || minutes > 59) {
      return;
    }
    instant += (fixed[1] === "-" ? -1 : 1) * (hours * 60 + minutes) * 60000;
    zone = "UTC";
  }

  // Reuse a single formatter across events and preview edits.
  if (zone !== lastZone) {
    try {
      lastFormatter = new Intl.DateTimeFormat("en-GB", {
        timeZone: zone, hourCycle: "h23",
        year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit"
      });
      lastZone = zone;
    } catch (error) {
      if (error instanceof RangeError) {
        return;
      }
      throw error;
    }
  }
  const parts = {};
  for (const { type, value } of lastFormatter.formatToParts(instant)) {
    parts[type] = value;
  }
  return parts;
}

export function validTimeZone(zone) {
  return !zone || Boolean(inZone(0, zone));
}

function dateParts(value, timeZone) {
  const match = typeof value === "string" && iso.exec(value.trim());
  if (!match) {
    return;
  }
  const [, year, month, day = "01", hour = "00", minute = "00", second = "00", fraction = "", offset] = match;
  const wallTime = year + "-" + month + "-" + day + "T" + hour + ":" + minute + ":" + second;
  const calendar = new Date(wallTime + "Z");
  // Reject rollover (e.g. February 30) and avoid the host machine's local zone.
  if (!Number.isFinite(calendar.getTime()) || !calendar.toISOString().startsWith(wallTime)) {
    return;
  }
  let parts = { year, month, day, hour, minute, second };
  if (offset) {
    const instant = Date.parse(wallTime + offset);
    if (!Number.isFinite(instant)) {
      return;
    }
    const zone = timeZone?.trim();
    if (zone) {
      parts = inZone(instant, zone) ?? parts;
    }
  }

  return { ...parts, fraction };
}

export function isDateValue(value) {
  return typeof value === "string" && Boolean(dateParts(value));
}

export function formatDate(value, format, timeZone) {
  const parts = dateParts(value, timeZone);
  if (!parts) {
    return "";
  }
  if (format === "") {
    return value;
  }
  const pattern = format?.trim() || "MM.YYYY";
  const tokens = {
    YYYY: parts.year.padStart(4, "0"), YY: parts.year.slice(-2), MM: parts.month, DD: parts.day,
    HH: parts.hour, mm: parts.minute, ss: parts.second, SSS: parts.fraction.padEnd(3, "0").slice(0, 3)
  };
  // Accept YYYY-mm-DD as well as YYYY-MM-DD. In HH:mm, mm always means minutes.
  let calendarPart = /YY|DD/.test(pattern);
  return pattern.replace(/YYYY|YY|MM|DD|HH|mm|ss|SSS/g, token => {
    if (token === "mm") {
      return calendarPart ? tokens.MM : tokens.mm;
    }
    calendarPart = token === "YYYY" || token === "YY" || token === "DD" || token === "MM";
    return tokens[token];
  });
}
