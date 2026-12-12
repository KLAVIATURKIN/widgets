import test from "node:test";
import assert from "node:assert/strict";
import { settingsGroups } from "../../settings/assets/model/schema.js";
import { decode, encode, evaluateCondition, flatten, ipv4 } from "../../runtime/config.js";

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
