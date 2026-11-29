import { test } from "node:test";
import assert from "node:assert/strict";
import { slaDue, slaState, ticketNumber, formatDuration } from "../src/lib/itsm";
import { generateTypeScript, lineDiff } from "../src/lib/workflows/codegen";
import { rank } from "../src/lib/search";
import { ACTION_NAMES } from "../src/lib/workflows/actions";

test("ticket numbers use type prefixes", () => {
  assert.equal(ticketNumber({ id: 7, type: "incident" }), "INC-0007");
  assert.equal(ticketNumber({ id: 1234, type: "change" }), "CHG-1234");
});

test("SLA: P1 incident is due in 4 hours", () => {
  const from = new Date("2026-01-01T00:00:00Z");
  assert.equal(slaDue("incident", "p1", from).toISOString(), "2026-01-01T04:00:00.000Z");
});

test("SLA state turns amber in the last 25% and red after breach", () => {
  const created = new Date(Date.now() - 3.5 * 3600_000);
  const base = { type: "incident" as const, priority: "p1" as const, createdAt: created, resolvedAt: null, status: "new" };
  assert.equal(slaState({ ...base, slaDueAt: slaDue("incident", "p1", created) }).state, "at_risk");
  assert.equal(slaState({ ...base, slaDueAt: new Date(Date.now() - 1000) }).state, "breached");
  assert.equal(slaState({ ...base, slaDueAt: new Date(Date.now() + 10 * 3600_000), createdAt: new Date() }).state, "ok");
});

test("formatDuration", () => {
  assert.equal(formatDuration(90 * 60_000), "1h 30m");
  assert.equal(formatDuration(-5 * 60_000), "-5m");
});

test("codegen emits one action call per step and escapes templates safely", () => {
  const code = generateTypeScript({
    name: "Test",
    summary: "s",
    version: 2,
    inputs: [{ name: "app", label: "App", required: true }],
    steps: [{ id: "s1", title: "Grant", action: "grant_app_access", params: { app: "{{input.app}} `x` ${bad}" } }],
  });
  assert.match(code, /ctx\.actions\.grantAppAccess\(\{ app: `\$\{ctx\.input\.app\} \\`x\\` \\\$\{bad\}` \}\)/);
  assert.match(code, /\(v2\)/);
});

test("lineDiff marks additions and removals", () => {
  const d = lineDiff("a\nb\nc", "a\nc\nd");
  assert.deepEqual(d.filter((x) => x.kind !== " ").map((x) => x.kind + x.text), ["-b", "+d"]);
});

test("rank finds the relevant KB article", () => {
  const items = [{ t: "Reset your password" }, { t: "Connect to the company VPN" }, { t: "Printer is offline" }];
  assert.equal(rank("my vpn won't connect", items, (i) => i.t, 1)[0].t, "Connect to the company VPN");
});

test("action catalogue contains only known safe actions", () => {
  assert.ok(ACTION_NAMES.includes("request_approval"));
  assert.ok(!ACTION_NAMES.includes("delete_user"));
});
