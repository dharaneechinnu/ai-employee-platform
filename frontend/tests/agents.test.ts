// Cost, token and schedule wording on the agent screens (src/lib/agents.ts, src/lib/history.ts).
import assert from "node:assert/strict";
import { test } from "node:test";

import { describeSchedule, fixTarget, fmtCost, fmtTokens } from "../src/lib/agents.ts";
import { fmtDuration, modelName, modelsLine, planWords, sinceFor } from "../src/lib/history.ts";

test("costs are short estimates", () => {
  assert.equal(fmtCost(null), "n/a");
  assert.equal(fmtCost(undefined), "n/a");
  assert.equal(fmtCost("0"), "$0");
  assert.equal(fmtCost("abc"), "$0", "a value the server could not price shows as $0, not NaN");
  assert.equal(fmtCost(0.00005), "under $0.0001");
  assert.equal(fmtCost("0.0042"), "$0.0042");
  assert.equal(fmtCost(1.23456), "$1.235");
});

test("tokens shorten past a thousand", () => {
  assert.equal(fmtTokens(999), "999");
  assert.equal(fmtTokens(12_345), "12.3k");
});

test("schedules read as a sentence", () => {
  assert.equal(describeSchedule({ frequency: "daily", time: "23:30", days: [], timezone: "Asia/Kolkata" }), "Every day at 11:30 PM (Asia/Kolkata)");
  assert.equal(describeSchedule({ frequency: "weekdays", time: "00:05", days: [], timezone: "UTC" }), "Monday to Friday at 12:05 AM (UTC)");
  assert.equal(describeSchedule({ frequency: "weekly", time: "12:00", days: [0], timezone: "UTC" }), "Every Monday at 12:00 PM (UTC)");
  assert.equal(describeSchedule({ frequency: "weekly", time: "09:00", days: [0, 2, 4], timezone: "UTC" }), "Every Monday, Wednesday and Friday at 9:00 AM (UTC)");
  assert.equal(describeSchedule({ frequency: "weekly", time: "09:00", days: [], timezone: "UTC" }), "Every week at 9:00 AM (UTC)");
});

test("a failed readiness check points to the right page", () => {
  assert.equal(fixTarget(null), null);
  assert.deepEqual(fixTarget("connect:google"), { to: "/connections", label: "Connect Google" });
  assert.deepEqual(fixTarget("reconnect:microsoft"), { to: "/connections", label: "Reconnect Microsoft 365" });
  assert.deepEqual(fixTarget("permissions"), { to: "/policies", label: "Open Permissions" });
  assert.equal(fixTarget("something-else"), null);
});

test("run history wording", () => {
  assert.equal(fmtDuration(null), "not started");
  assert.equal(fmtDuration(48), "48s");
  assert.equal(fmtDuration(160), "2m 40s");
  assert.equal(fmtDuration(3900), "1h 5m");
  assert.equal(modelName("openai/gpt-oss-120b"), "gpt-oss-120b");
  assert.equal(modelName("gemini-2.0-flash"), "gemini-2.0-flash");
  assert.equal(planWords("free"), "Free");
  assert.equal(planWords("paid"), "Paid");
  assert.equal(planWords(null as never), "Price unknown");
  assert.equal(modelsLine([]), "no model");
  assert.equal(modelsLine([{ model: "openai/gpt-oss-120b" }, { model: "x" }, { model: "y" }] as never), "gpt-oss-120b +2");
  assert.equal(sinceFor(null), undefined);
  const since = Date.parse(sinceFor(7) ?? "");
  assert.ok(Math.abs(Date.now() - 7 * 86_400_000 - since) < 5_000);
});
