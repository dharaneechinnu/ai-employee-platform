// The command palette and the shortcut sheet share one list (src/lib/commands.ts).
import assert from "node:assert/strict";
import { test } from "node:test";

import { COMMANDS, isTyping, keysFor } from "../src/lib/commands.ts";

test("no two commands share a shortcut or an id", () => {
  const ids = COMMANDS.map((c) => c.id);
  assert.equal(new Set(ids).size, ids.length);
  const go = COMMANDS.filter((c) => c.go).map((c) => c.go);
  assert.equal(new Set(go).size, go.length, `duplicate "G then" key in ${go.join(",")}`);
  const single = COMMANDS.filter((c) => c.key).map((c) => c.key);
  assert.equal(new Set(single).size, single.length);
});

test("every command goes to an app page", () => {
  for (const c of COMMANDS) assert.match(c.to, /^\/[a-z]/, c.id);
});

test("keys are shown as caps", () => {
  assert.deepEqual(keysFor({ id: "a", label: "A", group: "Go to", icon: "chat" as never, to: "/a", go: "c" }), ["G", "C"]);
  assert.deepEqual(keysFor({ id: "b", label: "B", group: "Actions", icon: "chat" as never, to: "/b", key: "n" }), ["N"]);
  assert.deepEqual(keysFor({ id: "c", label: "C", group: "Actions", icon: "chat" as never, to: "/c" }), []);
});

test("single-key shortcuts stay quiet while typing", () => {
  assert.equal(isTyping(null), false);
  assert.equal(isTyping({ tagName: "INPUT" } as never), true);
  assert.equal(isTyping({ tagName: "TEXTAREA" } as never), true);
  assert.equal(isTyping({ tagName: "DIV", isContentEditable: true } as never), true);
  assert.equal(isTyping({ tagName: "BUTTON" } as never), false);
});
