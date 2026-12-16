import assert from "node:assert/strict";
import { COMPONENTS, SETS, SLOTS, TOGGLES, componentById, setById } from "../scripts/features/resonator/data.js";
import { buildResonator, describeComponent, setPreview } from "../scripts/features/resonator/build.js";
import { SEED_ITEMS } from "../scripts/features/dig/seed.js";

assert.equal(new Set(SETS.map((s) => s.id)).size, SETS.length, "set ids are unique");
assert.equal(new Set(SETS.map((s) => s.color)).size, SETS.length, "every set has its own colour");
assert.equal(new Set(COMPONENTS.map((c) => c.id)).size, COMPONENTS.length, "component ids are unique");
assert.equal(new Set(COMPONENTS.map((c) => c.name)).size, COMPONENTS.length, "component names are unique");

const FRESH = new Set(["frequency", "trigger", "effect", "name", "actions"]);
for (const set of SETS) {
    for (const key of ["name", "theme", "icon", "color", "img"]) assert.ok(set[key], `${set.id} has ${key}`);
    assert.ok(set.ability.name && typeof set.ability.effect === "function", `${set.id} ability`);
    assert.ok(set.ability.effect(2).length > 20 && set.ability.effect(3) !== set.ability.effect(2), `${set.id} improves at 3 pieces`);
    assert.equal(setPreview(set.id).length, 2);
    for (const slot of SLOTS) assert.equal(COMPONENTS.filter((c) => c.set === set.id && c.slot === slot).length, 2, `${set.id} has two ${slot} components`);
}

for (const def of COMPONENTS) {
    assert.ok(setById(def.set) && SLOTS.includes(def.slot), def.id);
    assert.equal(def.tiers.length, 3, `${def.id} has three tiers`);
    assert.equal(new Set(def.tiers).size, 3, `${def.id}: tiers differ`);
    for (const key of def.toggles ?? []) assert.ok(TOGGLES[key], `${def.id}: toggle ${key} exists`);
    for (let tier = 1; tier <= 3; tier++) {
        const comp = { id: "x", cid: def.id, set: def.set, slot: def.slot, rank: tier };
        assert.ok(describeComponent(comp).length > 10);
        const built = buildResonator([comp]);
        const rules = (def.rules?.(tier) ?? []);
        for (const r of rules) {
            assert.ok(r.key, `${def.id} rule key`);
            if (r.key === "FlatModifier") {
                assert.equal(r.value, tier, `${def.id} tier ${tier}: bonus equals the tier`);
                const m = def.tiers[tier - 1].match(/\+(\d) item bonus/);
                assert.ok(m && Number(m[1]) === tier, `${def.id} tier ${tier}: text says +${tier} item bonus`);
            }
            assert.ok(!JSON.stringify(r).includes("bonusLimitBulk") && !JSON.stringify(r).includes("bonusEncumbranceBulk"), `${def.id}: those Bulk paths no longer exist in PF2e`);
            if (r.key === "Resistance") assert.equal(def.tiers[tier - 1].includes(`resistance ${r.value}`), true, `${def.id} tier ${tier}: resistance text matches ${r.value}`);
        }
        if (def.action) {
            const a = def.action(tier);
            assert.ok(a.name && a.actions !== undefined && a.text, `${def.id} action`);
            assert.ok(built.actions.some((x) => x.name === a.name), `${def.id} action is built`);
        }
    }
}

// two matching pieces unlock the ability, three improve it
for (const set of SETS) {
    const mine = COMPONENTS.filter((c) => c.set === set.id);
    const pieces = [mine[0], mine[2], mine[4]].map((def) => ({ id: def.id, cid: def.id, set: def.set, slot: def.slot, rank: 1 }));
    const two = buildResonator(pieces.slice(0, 2)), three = buildResonator(pieces);
    const s2 = two.sets.find((x) => x.id === set.id), s3 = three.sets.find((x) => x.id === set.id);
    assert.ok(s2.unlocked && s2.body, `${set.id} ability at 2 pieces`);
    assert.notEqual(s3.body, s2.body, `${set.id} improves at 3`);
    // a passive set ability has no action item; an active one has
    assert.equal(two.actions.some((a) => a.key === set.id), !set.ability.passive, `${set.id} action item matches passive flag`);
}

// the compendium seed: one find per component, with 16-character unique ids
const ids = SEED_ITEMS.map((i) => i._id);
assert.ok(ids.every((id) => id.length === 16), "seed ids are 16 characters");
assert.equal(new Set(ids).size, ids.length, "seed ids are unique");
assert.equal(SEED_ITEMS.filter((i) => i.flags["pf2e-tweaks"].resonatorComponent).length, COMPONENTS.length);
console.log(`resonator data tests passed (${SETS.length} sets, ${COMPONENTS.length} components)`);

// Elixir Metabolism is passive (no action) and has an effect item per tier in the pack
const meta = COMPONENTS.find((c) => c.id === "chemist-regulator-b");
assert.ok(!meta.action, "metabolism is passive");
const effects = SEED_ITEMS.filter((i) => i.type === "effect");
assert.equal(effects.length, 3);
for (const e of effects) assert.equal(e.system.rules[0].key, "TempHP");
assert.ok(setById("communication").ability.passive, "communication set bonus is passive");
console.log("passive and effect tests passed");
