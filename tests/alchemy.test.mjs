import assert from "node:assert/strict";
import { INGREDIENTS, ingredient, TIER_LEVELS, BUFFS } from "../scripts/features/alchemy/data.js";
import { riderEffect, compute, craftDC, effectRules, effectSource, gatherCount, gatherPick, ingredientSource, itemSource, resonant, slotLimit, tally, tierFor, yieldFor } from "../scripts/features/alchemy/rules.js";

const g = (id) => { const i = ingredient(id); assert.ok(i, id); return i; };
const brew = (base, mods, who = {}) => compute(g(base), mods.map(g), { tier: 1, rank: 1, level: 1, ...who });
const codes = (r) => r.errors.map((e) => e.code);
assert.equal(new Set(INGREDIENTS.map((i) => i.id)).size, INGREDIENTS.length);
for (const i of INGREDIENTS) assert.ok(i.tags.length && i.img && i.category, i.id);

// tiers follow the PF2e bomb levels
assert.deepEqual([1, 2, 3, 10, 11, 16, 17, 20].map(tierFor), [1, 1, 2, 2, 3, 3, 4, 4]);
assert.deepEqual([0, 1, 2, 3, 4].map(slotLimit), [0, 1, 2, 3, 3]);
assert.deepEqual([0, 1, 2, 3].map(yieldFor), [0, 0, 2, 3]);
assert.deepEqual([0, 1, 2, 3].map(gatherCount), [0, 0, 2, 3]);

// a plain bomb of each element, lesser tier, matches alchemist's fire / frost vial / bottled lightning
let r = brew("embershard", []);
assert.deepEqual([r.kind, r.itemLevel, r.profile.die, r.profile.dice, r.profile.persistent, r.profile.splash, r.profile.bonus, r.profile.range, codes(r)], ["bomb", 1, "d8", 1, 1, 1, 0, 20, []]);
r = brew("frostsalt", []);
assert.deepEqual([r.profile.die, r.profile.persistent, r.profile.notes.map((n) => n.code)], ["d6", 0, ["slow"]]);
r = brew("stormquartz", []);
assert.deepEqual(r.profile.notes.map((n) => n.code), ["offguard"]);
// greater and major scale like the official bombs: dice, splash, persistent and the attack bonus
r = brew("embershard", [], { tier: 3, rank: 2, level: 11 });
assert.deepEqual([r.itemLevel, r.profile.dice, r.profile.splash, r.profile.persistent, r.profile.bonus, codes(r)], [11, 3, 3, 3, 2, []]);
r = brew("embershard", [], { tier: 4, rank: 3, level: 17 });
assert.deepEqual([r.itemLevel, r.profile.dice, r.profile.bonus], [17, 4, 3]);

// modifiers cost one die step unless they resonate with the base (a shared tag)
r = brew("frostsalt", ["quicksilver"]); // both dense: free
assert.deepEqual([r.profile.die, r.profile.range, r.paying, r.resonant, codes(r)], ["d6", 40, 0, ["quicksilver"], []]);
r = brew("frostsalt", ["flash-powder"], { rank: 2 }); // d6 -> d4
assert.deepEqual([r.profile.die, r.paying, codes(r)], ["d4", 1, []]);
assert.equal(craftDC(20, r), 21);
r = brew("embershard", ["flash-powder", "wraithdust"], { rank: 2 }); // volatile resonates, wraithdust costs a step
assert.deepEqual([r.profile.die, r.paying, r.profile.ghost, r.profile.notes.map((n) => n.code)], ["d6", 1, true, ["persistent", "dazzle", "ghost"].filter((c) => c !== "persistent")]);
// the die cannot go below d4
assert.ok(codes(brew("frostsalt", ["flash-powder", "wraithdust", "pitch-resin"], { rank: 3 })).includes("Weak"));
// clinging adds persistent damage to a base without it; fire already has it
r = brew("stormquartz", ["pitch-resin"]);
assert.deepEqual([r.profile.persistent, r.profile.die], [1, "d4"]);
assert.ok(codes(brew("embershard", ["pitch-resin"])).includes("Redundant"));
assert.ok(codes(brew("stormquartz", ["thunder-grit"])).includes("Redundant"));
r = brew("embershard", ["volatile-ash"]);
assert.deepEqual([r.profile.splash, r.profile.radius, r.paying], [2, 10, 0]);

// slots, kinds, doubles, rank and level gates
assert.ok(codes(brew("embershard", ["flash-powder", "volatile-ash"])).includes("Slots"), "trained: one modifier");
assert.ok(codes(brew("embershard", ["honey-amber"])).includes("WrongKind"));
assert.ok(codes(brew("lifebloom", ["quicksilver"])).includes("WrongKind"));
assert.ok(codes(brew("embershard", ["wraithdust", "wraithdust"], { rank: 2 })).includes("Twice"));
assert.ok(codes(brew("embershard", ["quicksilver"], { rank: 0 })).includes("Untrained"));
assert.ok(codes(brew("embershard", [], { tier: 3, rank: 2, level: 7 })).includes("Level"));
assert.ok(codes(brew("embershard", [], { tier: 3, rank: 1, level: 11 })).includes("Rank"));
assert.ok(codes(brew("embershard", [], { tier: 4, rank: 2, level: 17 })).includes("Rank"));
assert.ok(codes(compute(g("quicksilver"), [], { tier: 1, rank: 1, level: 1 })).includes("NoBase"), "a modifier is no base");
assert.ok(codes(compute(null, [], { tier: 1, rank: 1, level: 1 })).includes("NoBase"));

// elixirs
r = brew("lifebloom", []);
assert.deepEqual([r.kind, r.profile.formula, effectRules(r)], ["heal", "1d6", null]);
r = brew("lifebloom", ["troll-sweat", "warding-salt"], { tier: 2, rank: 2, level: 3 });
assert.deepEqual([r.profile.formula, r.profile.tempHP, r.profile.ward, r.paying], ["2d6+4", 6, 1, 1]); // troll sweat resonates (living, viscous)
let fx = effectRules(r);
assert.deepEqual(fx.rules.map((x) => x.key), ["FlatModifier", "TempHP"]);
assert.deepEqual(fx.duration, { value: 10, unit: "minutes" });
r = brew("hawkweed", [], { tier: 2, rank: 1, level: 3 });
assert.deepEqual([r.profile.selector, r.profile.bonus, r.profile.type, r.profile.value, r.profile.unit], ["perception", 2, "item", 1, "hours"]);
r = brew("swiftroot", ["honey-amber"], { tier: 3, rank: 2, level: 11 }); // both living: resonant, free
assert.deepEqual([r.profile.bonus, r.profile.type, r.profile.value, r.profile.unit, r.paying], [10, "status", 1, "hours", 0]);
r = brew("ironbark", ["honey-amber"], { rank: 2 }); // 10 minutes become an hour
assert.deepEqual([r.profile.selector, r.profile.value, r.profile.unit], ["fortitude", 1, "hours"]);
r = brew("hawkweed", ["honey-amber"], { rank: 2 }); // an hour becomes six
assert.deepEqual([r.profile.value, r.profile.unit], [6, "hours"]);

// item sources
const bomb = itemSource(brew("embershard", ["wraithdust"], { rank: 2 }), { name: "Test bomb", description: "<p>x</p>", notes: { ghost: "ghost text" }, quantity: 2 });
assert.deepEqual([bomb.type, bomb.system.group, bomb.system.damage.die, bomb.system.damage.persistent.number, bomb.system.quantity, bomb.system.level.value], ["weapon", "bomb", "d6", 1, 2, 1]);
assert.equal(bomb.system.rules[0].text, "ghost text");
assert.deepEqual(bomb.system.traits.value, ["alchemical", "bomb", "consumable", "fire", "splash"]);
const heal = itemSource(brew("lifebloom", []), { name: "Heal", description: "" });
assert.deepEqual([heal.type, heal.system.category, heal.system.damage.formula, heal.system.damage.kind, heal.system.uses.autoDestroy], ["consumable", "elixir", "1d6", "healing", true]);
assert.equal(heal.flags["pf2e-tweaks"].alchemy.effect, undefined);
const buff = itemSource(brew("swiftroot", []), { name: "Buff", description: "" });
const flag = buff.flags["pf2e-tweaks"].alchemy.effect;
assert.equal(buff.system.damage, null);
assert.deepEqual([flag.rules[0].selector, flag.rules[0].value, flag.duration], ["land-speed", 5, { value: 10, unit: "minutes" }]);
const effect = effectSource(flag, { name: "Effect: Buff", description: "d" });
assert.deepEqual([effect.type, effect.system.duration.unit, effect.system.rules.length], ["effect", "minutes", 1]);
const ing = ingredientSource(g("embershard"), 3, { quantity: 2, name: "Greater Embershard", description: "" });
assert.deepEqual([ing.system.level.value, ing.system.quantity, ing.flags["pf2e-tweaks"].ingredient], [11, 2, { id: "embershard", tier: 3 }]);

// gathering: tier from level, count from the degree, only the chosen category
const rng = () => 0.5;
assert.deepEqual(gatherPick("mineral", 5, 1, rng), []);
assert.deepEqual(gatherPick("mineral", 5, 2, rng).map((p) => p.tier), [2, 2]);
assert.equal(gatherPick("plant", 20, 3, rng).length, 3);
assert.ok(gatherPick("catalyst", 1, 3, Math.random).every((p) => ingredient(p.id).category === "catalyst"));
assert.deepEqual(tally([{ id: "a", tier: 1 }, { id: "a", tier: 1 }, { id: "a", tier: 2 }]), [{ id: "a", tier: 1, count: 2 }, { id: "a", tier: 2, count: 1 }]);
assert.ok(resonant(g("frostsalt"), g("quicksilver")) && !resonant(g("frostsalt"), g("flash-powder")));
console.log("alchemy rules ok");

// riders become effects: conditions are granted, slow is a speed penalty, ghost-touch is a note only
const b = itemSource(brew("frostsalt", ["flash-powder"], { rank: 2, tier: 2, level: 3 }), { name: "B", description: "" });
assert.deepEqual(b.flags["pf2e-tweaks"].alchemy.riders, [{ code: "slow", feet: 10 }, { code: "dazzle", feet: 10 }]);
assert.deepEqual(riderEffect("slow", 10).rules, [{ key: "FlatModifier", selector: "all-speeds", type: "status", value: -10, slug: "wm-alchemy-slow" }]);
assert.equal(riderEffect("offguard").rules[0].key, "GrantItem");
assert.match(riderEffect("dazzle").rules[0].uuid, /conditionitems\.Item\.TkIyaNPgTZFBCCuh$/);
assert.equal(riderEffect("ghost"), null);
assert.deepEqual(itemSource(brew("embershard", ["wraithdust"], { rank: 2 }), { name: "G", description: "" }).flags["pf2e-tweaks"].alchemy.riders, []);
assert.equal(effectSource(riderEffect("slow", 5), { name: "E", description: "" }).system.duration.unit, "rounds");

// every text the module can ask for exists in the language file
import fs from "node:fs";
const lang = JSON.parse(fs.readFileSync(new URL("../lang/en.json", import.meta.url))).PF2E_TWEAKS.Alchemy;
const has = (key) => key.split(".").reduce((o, p) => o?.[p], lang) !== undefined;
const need = [];
for (const i of INGREDIENTS) {
    need.push(`Category.${i.category}`, `Role.${i.category}`);
    if (i.role === "base") { need.push(`Kind.${i.kind}`); if (i.kind === "bomb") need.push(`Element.${i.element}`, `Extra.${i.extra}`, ...(i.extra === "persistent" ? [] : [`Note.${i.extra}`])); if (i.kind === "buff") need.push(`Buff.${i.buff}`, `Thing.${i.buff}`, `BonusType.${BUFFS[i.buff].type}`, `Unit.${BUFFS[i.buff].unit}`); if (i.kind === "heal") need.push("Thing.heal"); if (i.kind === "bomb") need.push(`Thing.${i.element}`); }
    else need.push(`Mod.${i.effect}`, ...i.for.map((k) => `Kind.${k}`));
}
for (const n of [1, 2, 3, 4]) need.push(`Tier.${n}`);
for (const c of ["NoBase", "Untrained", "Level", "Rank", "Slots", "NotModifier", "WrongKind", "Twice", "Redundant", "Weak", "Changed"]) need.push(`Error.${c}`);
for (const c of ["offguard", "slow", "dazzle", "ghost"]) need.push(`Note.${c}`);
for (const c of ["offguard", "dazzle", "slow"]) need.push(`Rider.${c}`);
need.push("Apply", "NoTarget", "Applied", "NoGM");
for (const k of ["Slot.base", "Slot.modifier", "Stat.Damage", "Stat.Persistent", "Stat.Splash", "Stat.Range", "Stat.Attack", "Stat.Rider", "Stat.Heals", "Stat.TempHP", "Stat.Ward", "Stat.Effect", "Stat.Lasts", "Desc.bomb", "Desc.persistent", "Desc.heal", "Desc.vigor", "Desc.ward", "Desc.buff", "Desc.made", "Card.Title", "Card.Made", "Card.Extra", "Card.Failed", "Card.Time", "Card.FlatCheck", "Card.Kept", "Card.Broke", "GM.Give", "GM.To", "GM.Tier", "GM.Amount", "GM.Random", "GM.RandomGo", "GM.Search", "GM.AllCategories", "Found", "FoundNothing", "EffectName", "EffectText", "BrewName", "Missing", "Given", "GivenRandom", "ForKinds", "IngredientText"]) need.push(k);
assert.deepEqual(need.filter((k) => !has(k)), []);
console.log("alchemy text ok");
