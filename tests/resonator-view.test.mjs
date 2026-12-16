import fs from "node:fs";
import assert from "node:assert/strict";
import { renderDevice } from "../scripts/features/resonator/view.js";
import { COMPONENTS } from "../scripts/features/resonator/data.js";

const lang = JSON.parse(fs.readFileSync(new URL("../lang/en.json", import.meta.url))).PF2E_TWEAKS.Resonator;
const t = (k, d = {}) => k.split(".").reduce((o, p) => o[p], lang).replace(/\{(\w+)\}/g, (_, x) => d[x]);
const mk = (i, id, rank) => ({ id, cid: COMPONENTS[i].id, set: COMPONENTS[i].set, slot: COMPONENTS[i].slot, rank });
const pool = [mk(0, "t", 1), mk(1, "a", 1), mk(2, "b", 1), mk(3, "d", 1), mk(4, "e", 2)];
const base = { actorName: "Flix", level: 8, canEdit: true, unlocked: true, isGM: false, isOwner: true, canFeed: true, pool, slots: { lens: null, regulator: null, core: null }, equipped: [], gm: { cid: COMPONENTS[0].id, rank: 1 }, t, selected: { kind: "pool", id: "t" }, feed: null };

// offered when level and spares allow it
let html = renderDevice(base);
assert.match(html, /data-action="resFeedStart"/);
assert.match(html, /raise it to tier II/);
// level too low: explained, no button
html = renderDevice({ ...base, level: 7 });
assert.ok(!html.includes("resFeedStart"));
assert.match(html, /opens at character level 8/);
// not enough spares for the tier II component
html = renderDevice({ ...base, level: 15, selected: { kind: "pool", id: "e" } });
assert.ok(!html.includes("resFeedStart"));
assert.match(html, /you have 0/);
// the level is checked first: at level 8 the same component says when tier III opens
assert.match(renderDevice({ ...base, selected: { kind: "pool", id: "e" } }), /opens at character level 15/);
// a viewer who may not change anything gets no button
assert.ok(!renderDevice({ ...base, canFeed: false }).includes("resFeedStart"));
// feeding: spares of the same tier are marked, the other tier is dimmed, confirm needs all three
html = renderDevice({ ...base, feed: { target: "t", chosen: ["a"] } });
assert.match(html, /feed-target/);
assert.match(html, /feed-off/);
assert.equal((html.match(/class="wm-respart[^"]*feedable/g) || []).length, 3, "the three other tier I components");
assert.match(html, /resFeedConfirm"\s+disabled/);
html = renderDevice({ ...base, feed: { target: "t", chosen: ["a", "b", "d"] } });
assert.ok(!/resFeedConfirm"\s+disabled/.test(html));
assert.match(html, /\(3\/3\)/);

// Chemist: the Brew button shows once two Chemist components are installed, and is off when no brews are left
const chem = (id, n) => { const c = COMPONENTS.find((x) => x.id === id); return { id: "q" + n, cid: c.id, set: c.set, slot: c.slot, rank: 1 }; };
const chemSlots = { lens: chem("chemist-lens-a", 1), regulator: chem("chemist-regulator-a", 2), core: null };
html = renderDevice({ ...base, selected: null, slots: chemSlots, brewsLeft: 1 });
assert.match(html, /data-action="resBrew">/);
assert.match(html, /1 left today/);
assert.match(renderDevice({ ...base, selected: null, slots: chemSlots, brewsLeft: 0 }), /data-action="resBrew" disabled/);
assert.ok(!renderDevice({ ...base, selected: null, slots: { ...chemSlots, regulator: null }, brewsLeft: 1 }).includes("resBrew"), "one piece does not unlock it");
assert.ok(!renderDevice({ ...base, selected: null, slots: chemSlots, isOwner: false, brewsLeft: 1 }).includes("resBrew"), "only the owner");
console.log("resonator view tests passed");
