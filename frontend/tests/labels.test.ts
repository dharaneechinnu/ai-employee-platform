// Plain-English names for tools, packs, models and permission reasons (src/lib/labels.ts).
import assert from "node:assert/strict";
import { test } from "node:test";

import {
  aiChoiceLabel,
  aiChoiceValue,
  effectLabel,
  formatDateTime,
  groupKey,
  groupTitle,
  modelLabel,
  packLabel,
  packOrder,
  parseAiChoice,
  plainReason,
  toolAction,
  toolBlurb,
  toolLabel,
} from "../src/lib/labels.ts";

test("known tools read as plain English, unknown ones are tidied", () => {
  assert.equal(toolLabel("gmail_send"), "Send a Gmail email");
  assert.equal(toolLabel("crm_lookup-contact"), "Crm lookup contact");
  assert.equal(toolAction("gmail_send"), "send a Gmail email");
});

test("packs and effects have names, with a tidy fallback", () => {
  assert.equal(packLabel("microsoft"), "Microsoft 365");
  assert.equal(packLabel("new_pack"), "New pack");
  assert.equal(effectLabel("destructive"), "Can't be undone");
  assert.equal(effectLabel("odd_effect"), "Odd effect");
});

test("model names say the provider once", () => {
  assert.equal(modelLabel("auto"), "Automatic AI");
  assert.equal(modelLabel("gemini-flash"), "Automatic AI", "the old default still means automatic");
  assert.equal(modelLabel("gemini-2.0-flash"), "gemini-2.0-flash");
  assert.equal(modelLabel("anthropic:sonnet-x"), "Claude sonnet-x");
  assert.equal(modelLabel("groq:llama-3"), "Groq llama-3");
  assert.equal(modelLabel("openrouter:openai/gpt-oss:free"), "OpenRouter openai/gpt-oss:free", "only the first colon splits");
});

test("the AI choice round-trips through one select value", () => {
  assert.equal(aiChoiceValue("auto", undefined), "auto|balanced");
  assert.equal(aiChoiceValue("", "cost"), "auto|cost");
  assert.equal(aiChoiceValue("groq:llama-3", "cost"), "groq:llama-3", "a pinned model ignores routing");
  assert.deepEqual(parseAiChoice("auto|private"), { model: "auto", routing: "private" });
  assert.deepEqual(parseAiChoice("groq:llama-3"), { model: "groq:llama-3" });
  assert.equal(aiChoiceLabel("auto", "quality"), "Automatic · Best quality");
  assert.equal(aiChoiceLabel("auto"), "Automatic · Balanced");
  assert.equal(aiChoiceLabel("auto", "unknown"), "Automatic");
  assert.equal(aiChoiceLabel("groq:llama-3"), "Groq llama-3");
});

test("server reasons become readable lines", () => {
  assert.equal(plainReason("platform default for google destructive actions"), "Default for Google Workspace · can't be undone");
  assert.equal(plainReason("Platform default for this tool"), "Default for this tool");
  assert.equal(plainReason("set by you on 2 May"), "Set by you on 2 May");
});

test("dates read the same for everyone and bad input is left as is", () => {
  assert.match(formatDateTime("2026-10-14T14:11:00Z"), /14 Oct 2026/);
  assert.equal(formatDateTime("not a date"), "not a date");
});

test("tool blurbs fall back to the first sentence of the description", () => {
  assert.equal(toolBlurb("web_search", "ignored"), "Looks things up on the web.");
  assert.equal(toolBlurb("custom", "Finds a contact.   Then more text."), "Finds a contact.");
  const long = toolBlurb("custom", "x".repeat(200));
  assert.equal(long.length, 140);
  assert.ok(long.endsWith("…"));
});

test("tool groups keep everyday helpers first", () => {
  assert.ok(packOrder("clock") < packOrder("google"));
  assert.equal(packOrder("never-heard-of-it"), packOrder("other-unknown"), "unknown packs go last together");
  assert.equal(groupKey("calculator"), "basics");
  assert.equal(groupTitle("basics"), "Everyday helpers");
  assert.equal(groupTitle(groupKey("github")), "GitHub");
});
