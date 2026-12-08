import assert from "node:assert/strict";
import { renderDigHtml } from "../scripts/features/dig/view.js";
import { emptyState } from "../scripts/features/dig/state.js";
import { ARTIFACT_TIERS } from "../scripts/features/dig/data.js";
import { makeTokens } from "../scripts/features/dig/loot.js";

const view = { isGM: true, tokenMode: true, t: (k, d) => (d?.n !== undefined ? `${k}:${d.n}` : k), actors: {}, pity: { value: 1, max: 6 }, defaults: { level: 3, baseDc: 18, location: "" } };
const idle = renderDigHtml(emptyState(), view);
assert.ok(!idle.includes("wm-pity"), "no fortune bar with tokens");
assert.ok(idle.includes("Focus.tokens"));
assert.ok(renderDigHtml(emptyState(), { ...view, tokenMode: false }).includes("wm-pity"));

const p = { a: { id: "a", name: "A", img: "", status: "pending", focus: "none" } };
const rolling = renderDigHtml({ ...emptyState(), phase: "rolling", tokens: true, participants: p }, view);
assert.ok(rolling.includes("Help.Tokens") && !rolling.includes("Help.Pity"));

const results = { items: [{ ...makeTokens(ARTIFACT_TIERS[2]), owner: "a", ownerName: "A" }] };
const shown = renderDigHtml({ ...emptyState(), phase: "revealed", tokens: true, participants: p, results, opened: [0] }, view);
assert.ok(shown.includes("TokenCount:8") && shown.includes(">A<"));
console.log("all dig view tests passed");
