import assert from "node:assert/strict";
import { matches } from "../scripts/features/forge/gm-view.js";
import { CATEGORIES, COMPONENTS, MOLDS, slotsFor } from "../scripts/features/forge/data.js";
import { compute, validate, cost, spending, chunksNeeded, gradesFor, waveDice, ruleElements, weaponSource, moldFromWeapon, craftDC, withCategory, fits } from "../scripts/features/forge/rules.js";

const mold = (id) => MOLDS.find((m) => m.id === id);
const p = (id) => { const c = COMPONENTS.find((x) => x.id === id); assert.ok(c, id); return c; };
const codes = (r) => r.errors.map((e) => e.code);
assert.equal(new Set(COMPONENTS.map((c) => c.id)).size, COMPONENTS.length);

// the four example builds from the draft
let r = compute(mold("sword"), [p("broad-blade"), p("wooden-grip"), p("wolf-teeth")]);
assert.deepEqual([r.die, r.hands, r.bulk, r.points, r.traits, codes(r)], ["d12", "2", 1, 1, ["backstabber"], []]);
r = compute(mold("sword"), [p("ember-alloy")]);
assert.deepEqual([r.die, r.alloy, r.points, codes(r)], ["d6", { type: "fire", size: "d4" }, 0, []]);
r = compute(mold("knife"), [p("balanced-pommel"), p("throwing-weight"), p("double-edge"), p("wolf-teeth")]);
assert.deepEqual([r.die, r.points, r.bulk, codes(r)], ["d4", 5, 0.1, []]);
assert.deepEqual(r.traits, ["agile", "thrown-10", "versatile-s", "backstabber"]);
r = compute(mold("bow"), [p("great-limbs"), p("gut-string")]);
assert.deepEqual([r.die, r.hands, r.range, r.bulk, r.points, codes(r)], ["d8", "2", 100, 2, 2, []]);

// blocks
assert.ok(codes(compute(mold("sword"), [p("broad-blade"), p("balanced-pommel")])).includes("Agile"));
assert.ok(codes(compute(mold("sword"), [p("balanced-pommel")])).includes("Agile"), "d8 is too big for agile");
assert.deepEqual(codes(compute(mold("sword"), [p("slim-blade"), p("balanced-pommel")])), []);
assert.ok(codes(compute(mold("sword"), [p("serrated-edge")])).includes("Points"));
assert.ok(codes(compute(mold("axe"), [p("great-head"), p("long-haft")])).includes("AlreadyTwoHanded"));
assert.ok(codes(compute(mold("knife"), [p("slim-blade"), p("wrapped-grip")])).includes("HasTrait"));
assert.ok(codes(compute(mold("knife"), [p("lead-core"), p("balanced-pommel")])).includes("Blocked"));
assert.ok(codes(compute(mold("axe"), [p("long-haft"), p("throwing-weight")])).includes("Thrown"));
r = compute(mold("knife"), [p("ember-alloy-greater")]);
assert.deepEqual([r.die, r.alloy, codes(r)], ["d4", { type: "fire", flat: 2 }, []]);
assert.ok(codes(compute(mold("sword"), [p("ember-alloy"), p("frost-alloy")])).includes("OneAlloy"));
assert.ok(codes(validate(mold("sword"), { extra: p("ember-alloy-greater") }, 4, 9)).includes("Level"));
assert.deepEqual(codes(validate(mold("sword"), { extra: p("ember-alloy-greater") }, 4, 10)), []);
// the wizard's simple agile fire sword
r = compute(withCategory(mold("sword"), "simple"), [p("slim-blade"), p("balanced-pommel"), p("ember-alloy")]);
assert.deepEqual([r.die, r.alloy, r.traits, r.points, codes(r)], ["d4", { type: "fire", flat: 1 }, ["finesse", "agile"], 1, []]);
// enchantments: no points, no proficiency slot, magical
r = validate(mold("sword"), { head: p("broad-blade"), handle: p("wooden-grip"), enchant: p("wave") }, 1);
assert.deepEqual([codes(r), r.points, r.traits, r.grants.map((g) => g.type)], [[], 0, ["magical"], ["wave"]]);
assert.ok(codes(validate(mold("sword"), { extra: p("glow") }, 4)).includes("Fit"));
assert.equal(weaponSource({ mold: mold("sword"), result: r, metal: "steel", level: 9, name: "x", description: "", dc: 26 }).flags["pf2e-tweaks"].enchant.grants.length, 1);
assert.deepEqual([waveDice(1), waveDice(9), waveDice(20)], [1, 5, 10]);
// a component made before 0.29 still works
assert.equal(compute(mold("sword"), [{ id: "old", name: "old", cost: 1, effects: [{ type: "split", value: "acid" }] }]).alloy.size, "d4");
assert.deepEqual(codes(compute(mold("spear"), [p("double-edge")])), []);

// slots and fit
assert.ok(codes(validate(mold("sword"), { head: p("broad-blade"), handle: p("wooden-grip"), extra: p("wolf-teeth") }, 1)).includes("Slots"));
assert.deepEqual(codes(validate(mold("sword"), { head: p("broad-blade"), handle: p("wooden-grip"), extra: p("wolf-teeth") }, 2)), []);
assert.ok(codes(validate(mold("bow"), { head: p("broad-blade") }, 4)).includes("Fit"));
assert.ok(codes(validate(mold("sword"), {}, 0)).includes("Untrained"));

// metal, price, spending
assert.deepEqual(gradesFor("silver", 1), []);
assert.deepEqual(gradesFor("silver", 10), ["low", "standard"]);
assert.equal(chunksNeeded(mold("knife"), []), 1);
const parts = [p("broad-blade")];
r = compute(mold("sword"), parts);
const silver = cost(mold("sword"), "silver", "low", r, parts);
assert.deepEqual(silver, { total: 4800, chunks: 2, chunkValue: 2000, copper: 2800 });
assert.equal(cost(mold("sword"), "steel", null, r, parts).copper, 100);
assert.deepEqual(spending(silver, 1), { chunks: 0, copper: 0, made: false });
assert.deepEqual(spending(silver, 3), { chunks: 1, copper: 2800, made: true, saved: "chunk" });
assert.deepEqual(spending({ chunks: 0, copper: 100 }, 3), { chunks: 0, copper: 75, made: true, saved: "gold" });
assert.equal(craftDC(20, parts), 21);

// item
r = compute(mold("sword"), [p("ember-alloy")]);
assert.deepEqual([ruleElements(r)[0].dieSize, ruleElements(r)[0].diceNumber], ["d4", 1]);
assert.equal(ruleElements(compute(mold("knife"), [p("ember-alloy")]))[0].key, "FlatModifier");
const src = weaponSource({ mold: mold("sword"), result: r, metal: "silver", grade: "low", level: 5, name: "x", description: "" });
assert.deepEqual([src.system.damage.die, src.system.material, src.system.level.value], ["d6", { type: "silver", grade: "low" }, 5]);

// custom mold from a weapon
const dagger = { type: "weapon", name: "Dagger", img: "a", system: { group: "knife", damage: { die: "d4", damageType: "piercing" }, bulk: { value: 0.1 }, price: { value: { sp: 2 } }, category: "simple", usage: { value: "held-in-one-hand" }, traits: { value: ["agile", "finesse", "thrown-10", "versatile-s"] } } };
const m = moldFromWeapon(dagger, "c1");
assert.deepEqual([m.budget, m.traits, m.price, m.family], [5, [], 20, "knife"]);
assert.equal(moldFromWeapon({ type: "weapon", system: { group: "firearm", damage: { die: "d6" } } }, "x"), null);
// weapon categories
const simple = withCategory(mold("sword"), "simple");
assert.deepEqual([simple.die, simple.budget, simple.baseItem], ["d6", 1, null]);
assert.equal(withCategory(mold("sword"), "martial"), mold("sword"));
assert.deepEqual([withCategory(mold("club"), "martial").die, withCategory(mold("club"), "advanced").budget], ["d8", 3]);
assert.ok(codes(compute(mold("hammer"), [p("heavy-head")])).includes("DieBigOneHand"));
r = compute(withCategory(mold("hammer"), "advanced"), [p("heavy-head")]);
assert.deepEqual([r.die, codes(r)], ["d10", []]);
assert.deepEqual(codes(compute(mold("hammer"), [p("heavy-head"), p("long-haft")])), []);

// no dead parts: everything that says it fits a mold can be used on it in some build
for (const base of MOLDS) for (const c of COMPONENTS) {
    const slot = slotsFor(base.family).find((s) => fits(c, base.family, s));
    if (!slot) continue;
    const others = slotsFor(base.family).filter((s) => s !== slot);
    const usable = (m) => {
        const go = (i, sel) => !validate(m, sel, 4).errors.length
            || (i < others.length && [null, ...COMPONENTS.filter((x) => fits(x, m.family, others[i]))].some((x) => go(i + 1, x ? { ...sel, [others[i]]: x } : sel)));
        return go(0, { [slot]: c });
    };
    assert.ok(CATEGORIES.some((cat) => usable(withCategory(base, cat))), `${c.id} can never be used on ${base.id}`);
}
const row = { slot: "head", groups: "sword axe", custom: "0", find: "hooked tip trip" };
const none = { text: "", slot: "", family: "", source: "" };
assert.ok(matches(row, none));
assert.ok(matches(row, { ...none, text: "TRIP hook", family: "axe", slot: "head", source: "builtin" }));
assert.ok(!matches(row, { ...none, family: "bow" }));
assert.ok(!matches(row, { ...none, source: "custom" }));
assert.ok(matches({ ...row, groups: "*" }, { ...none, family: "bow" }));
console.log("forge ok");
