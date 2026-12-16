import assert from "node:assert/strict";
import { resolveDig, normalizeFind } from "../scripts/features/dig/loot.js";
import { COMPONENTS } from "../scripts/features/resonator/data.js";

const mk = (c) => ({ ...normalizeFind({ uuid: c.id, name: c.name, img: "", type: "treasure", gp: 0, defaults: { mode: "special", chance: 5 } }, {}), set: c.set });
const finds = COMPONENTS.map(mk);
const session = { participants: Object.fromEntries(Array.from({ length: 4 }, (_, i) => [`p${i}`, { status: "rolled", degree: 3, focus: "component" }])) };
const dig = (disabledSets) => resolveDig(session, { finds, weights: { artifact: 0, document: 0, component: 100 }, maxSpecial: 50, disabledSets }, null);
const setsFound = (r) => new Set(r.items.filter((i) => i.kind === "special").map((i) => COMPONENTS.find((c) => c.id === i.uuid).set));

const seen = new Set();
for (let n = 0; n < 400; n++) {
    const off = setsFound(dig(["shadow", "weave"]));
    assert.ok(!off.has("shadow") && !off.has("weave"), "switched-off sets never drop");
    for (const s of off) seen.add(s);
}
const expected = [...new Set(COMPONENTS.map((c) => c.set))].filter((id) => id !== "shadow" && id !== "weave").sort();
assert.deepEqual([...seen].sort(), expected, "the sets left on still drop");

// everything off: no components at all, and nothing crashes
const none = dig(COMPONENTS.map((c) => c.set));
assert.equal(setsFound(none).size, 0);
// nothing switched off: all sets can show up
const all = new Set();
for (let n = 0; n < 400; n++) for (const s of setsFound(dig([]))) all.add(s);
assert.equal(all.size, new Set(COMPONENTS.map((c) => c.set)).size);
console.log("dig set switch tests passed");
