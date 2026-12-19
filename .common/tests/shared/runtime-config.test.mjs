import test from "node:test";
import assert from "node:assert/strict";
import { isDateValue, validTimeZone } from "../../runtime/date.js";
import { settingsGroups } from "../../settings/assets/model/schema.js";
import { decode, encode, evaluateCondition, flatten, ipv4, resolve } from "../../runtime/config.js";

test("checkbox conditions use typed comparisons without evaluating expressions", () => {
  const cases = [
    ["Alex", "equals", "Alex", true],
    ["Alex", "equals", "alex", false],
    [250, "equals", 250, true],
    [250, "equals", "250", false],
    ["Alex", "equalsIgnoreCase", "ALEX", true],
    ["Alex", "contains", "le", true],
    ["Alex", "contains", "LE", false],
    ["Alex", "containsIgnoreCase", "LE", true],
    [true, "isTrue", undefined, true],
    ["true", "isTrue", undefined, false],
    [false, "isFalse", undefined, true],
    [0, "isFalse", undefined, false],
    ["Alex", "alert(1)", null, false]
  ];
  for (const [actual, op, expected, result] of cases) {
    assert.equal(evaluateCondition(actual, op, expected), result);
  }
});

test("each widget shares the same WebSocket endpoint defaults and validates imported IPv4", () => {
  const fields = flatten(settingsGroups({ groups: [{ id: "example", fields: [] }] }));
  const base = new URL("http://127.0.0.1:7474/widgets/example/index.html");
  assert.equal(fields.find((field) => field.id === "host").default, "127.0.0.1");
  assert.equal(fields.find((field) => field.id === "port").default, 8080);
  assert.equal(ipv4("192.168.001.034"), "192.168.1.34");
  assert.equal(ipv4("999.0.0.1"), undefined);
  assert.equal(ipv4("127.0.0.1/other"), undefined);

  const local = decode(fields, new URLSearchParams("host=not-an-ip&port=9090"));
  assert.equal(local.values.host, "127.0.0.1");
  assert.equal(local.values.port, 9090);

  const edited = decode(fields, new URLSearchParams("host=192.168.1.25&port=9090"));
  const url = encode(fields, edited, base);
  assert.equal(url.searchParams.get("host"), "192.168.1.25");
  assert.deepEqual(decode(fields, url.searchParams), edited);
});

test("empty checks apply to ordinary checkboxes and round-trip without a comparison operand", () => {
  const field = { id: "flag", type: "checkbox", default: false };
  for (const op of ["ifEmpty", "ifNotEmpty"]) {
    const binding = { key: "event.caption", op };
    const url = encode([field], { values: {}, bindings: { flag: binding } }, "https://example.test/");
    const state = decode([field], url.searchParams);
    assert.deepEqual(state.bindings.flag, binding);
    for (const caption of [null, undefined, "", " \n ", 0, false, "0", "Message"]) {
      const expected = [null, undefined, "", " \n "].includes(caption);
      const actual = resolve([field], {}, state, { data: { caption } }).flag;
      assert.equal(actual, op === "ifEmpty" ? expected : !expected);
    }
  }
});

test("the JSON picker recognizes calendar dates and Streamer.bot timestamps without guessing from IDs", () => {
  for (const value of ["2024-02-29", "2023-02-04T18:33:04Z", "2026-12-16T22:17:15.766979+01:00"]) {
    assert.equal(isDateValue(value), true, value);
  }
  for (const value of ["2025-02-29", "2024-13-05", "2024-01-02T32:01Z", "2026-01-01T22:00:00+28:00",
    "18:33", "20231214", "2026-02-04 is a date", 2024, null, false]) {
    assert.equal(isDateValue(value), false, String(value));
  }
  for (const zone of ["", "UTC", "Europe/Warsaw", "+05:30"]) {
    assert.equal(validTimeZone(zone), true, zone);
  }
  for (const zone of ["+25:00", "-01:60", "Invalid/Zone"]) {
    assert.equal(validTimeZone(zone), false, zone);
  }
});

test("ordinary text fields can bind a formatted date without requiring an event profile", () => {
  const fields = [{ id: "label", type: "input-field", format: "text", bindValue: true, default: "Unknown" }];
  const state = decode(fields, new URLSearchParams());
  state.bindings.label = { key: "event.activity.date", dateFormat: "DD.MM.YYYY HH:mm", timeZone: "+05:30" };
  const url = encode(fields, state, new URL("https://example.org/widget"));
  const restored = decode(fields, url.searchParams);
  const packet = { data: { activity: { date: "2023-02-04T18:33:04Z" } } };
  assert.deepEqual(restored, state);
  assert.equal(resolve(fields, {}, restored, packet).label, "05.02.2023 00:03");
  assert.equal(resolve(fields, {}, restored).label, "Unknown");
});
