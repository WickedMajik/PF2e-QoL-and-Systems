/** Forge rules (pure, no Foundry globals): what a mold + metal + components turn into. */
import { MODULE_ID } from "../../config.js";
import { DICE, ALLOY_TIERS, ELEMENTS, METALS, SLOTS_BY_RANK, TRAIT_COSTS, GROUP_FAMILY, slotType } from "./data.js";

const dieIndex = (d) => DICE.indexOf(d);
export const slotLimit = (rank) => SLOTS_BY_RANK[Math.max(0, Math.min(4, rank))];
export const fits = (component, family, slot) => component.slot === slotType(slot) && (component.groups.includes("*") || component.groups.includes(family));

/**
 * The mold made as a simple, martial or advanced weapon. Simple has a die one size smaller than martial;
 * advanced has the martial die, 2 more points, and may reach d10 in one hand.
 */
export function withCategory(mold, category) {
    const natural = mold.category;
    if (!category || category === natural) return mold;
    const size = (c) => (c === "simple" ? 0 : 1);
    const die = DICE[Math.max(0, Math.min(DICE.length - 1, dieIndex(mold.die) + size(category) - size(natural)))];
    const extra = (c) => (c === "advanced" ? 2 : 0);
    return {
        ...mold, category, die, baseItem: null,
        budget: Math.max(0, mold.budget + extra(category) - extra(natural)),
        maxDie: DICE[Math.max(dieIndex(die), dieIndex(mold.maxDie))],
    };
}

/**
 * Apply the components to a mold.
 * @returns {{die, alloy, hands, traits, bulk, range, light, skills, notes, grants, points, budget, errors: {code, data}[]}}
 */
export function compute(mold, parts) {
    const errors = [];
    const fail = (code, data = {}) => errors.push({ code, data });
    let step = 0, bulkShift = 0, range = mold.range, alloy = null, light = 0, two = 0, points = 0;
    const traits = [...mold.traits];
    const added = [], blocked = [], skills = [], notes = [], grants = [], ids = new Set();
    let enchanted = false;

    for (const part of parts) {
        if (ids.has(part.id)) fail("Twice", { name: part.name });
        ids.add(part.id);
        if (part.slot === "enchant") enchanted = true;
        else points += part.cost;
        for (const effect of part.effects ?? []) {
            if (effect.type === "die") step += effect.value;
            else if (effect.type === "bulk") bulkShift += effect.value;
            else if (effect.type === "hands") two += 1;
            else if (effect.type === "range") range = (range ?? 0) + effect.value;
            else if (effect.type === "light") light = Math.max(light, effect.value);
            else if (effect.type === "block") blocked.push(effect.value);
            else if (effect.type === "skill") skills.push(effect);
            else if (effect.type === "note") notes.push(effect.value);
            else if (["cantrip", "wave", "return"].includes(effect.type)) grants.push(effect);
            // "split" is the pre-0.29 alloy effect, still found on components made then
            else if (effect.type === "alloy" || effect.type === "split") {
                if (alloy) fail("OneAlloy");
                else if (ELEMENTS.includes(effect.value)) alloy = { type: effect.value, size: effect.size ?? "d4" };
            } else if (effect.type === "trait") {
                const value = effect.value === "versatile" ? (mold.damageType === "piercing" ? "versatile-s" : "versatile-p") : effect.value;
                added.push(value);
            }
        }
    }

    if (two > 1 || (two && mold.hands === "2")) fail("AlreadyTwoHanded");
    const hands = two ? "2" : mold.hands;
    for (const value of added) {
        const family = value.replace(/-d?\d+$/, "");
        if (traits.some((other) => other === value || other.replace(/-d?\d+$/, "") === family)) fail("HasTrait", { trait: value });
        else traits.push(value);
    }

    if (enchanted && !traits.includes("magical")) traits.push("magical");

    // die size: the mold's own limit; one-handed stops at d8 (advanced d10)
    const cap = Math.max(dieIndex(mold.die), Math.min(dieIndex(mold.maxDie), dieIndex(hands === "2" ? "d12" : mold.category === "advanced" ? "d10" : "d8")));
    const index = dieIndex(mold.die) + step;
    if (index < 0) fail("DieSmall");
    const oneHandLimit = hands !== "2" && mold.category !== "advanced" && cap === dieIndex("d8") && dieIndex(mold.maxDie) > cap;
    if (index > cap) fail(oneHandLimit ? "DieBigOneHand" : "DieBig", { die: DICE[cap] });
    let finalDie = DICE[Math.max(0, Math.min(DICE.length - 1, index))];

    // an alloy costs one die step and adds one elemental die (never more with striking); a d4 cannot shrink, so it gets a small flat bonus
    if (alloy) {
        if (finalDie === "d4") alloy = { type: alloy.type, flat: (ALLOY_TIERS.find((t) => t.size === alloy.size) ?? ALLOY_TIERS[0]).flat };
        else finalDie = DICE[dieIndex(finalDie) - 1];
    }

    if (traits.includes("agile") && (hands === "2" || dieIndex(finalDie) > dieIndex("d6"))) fail("Agile");
    if (traits.some((v) => v.startsWith("thrown-")) && hands === "2" && added.some((v) => v.startsWith("thrown-"))) fail("Thrown");
    for (const value of blocked) if (traits.includes(value)) fail("Blocked", { trait: value });

    // light (L) counts as nothing when adding up, and nothing at all becomes L again
    let bulk = mold.bulk;
    if (bulkShift) {
        const whole = Math.floor(mold.bulk) + bulkShift;
        bulk = whole > 0 ? whole : 0.1;
    }

    if (points > mold.budget) fail("Points", { points, budget: mold.budget });
    return { die: finalDie, alloy, hands, traits, bulk, range, light, skills, notes, grants, points, budget: mold.budget, errors };
}

/** Problems with the selection as a whole, including the crafter's slot limit and fit */
export function validate(mold, selection, rank, level = 20) {
    const entries = Object.entries(selection).filter(([, part]) => part);
    const physical = entries.filter(([slot]) => slot !== "enchant"); // the enchantment needs no proficiency slot
    const result = compute(mold, entries.map(([, part]) => part));
    for (const [, part] of entries) if (level < (part.level ?? 0)) result.errors.push({ code: "Level", data: { name: part.name, level: part.level } });
    for (const [slot, part] of entries) if (!fits(part, mold.family, slot)) result.errors.push({ code: "Fit", data: { name: part.name } });
    if (rank < 1) result.errors.push({ code: "Untrained", data: {} });
    else if (physical.length > slotLimit(rank)) result.errors.push({ code: "Slots", data: { n: slotLimit(rank) } });
    return result;
}

/** Grades of a metal the crafter's level allows, lowest first */
export const gradesFor = (metal, level) => Object.entries(METALS[metal]?.grades ?? {}).filter(([, [min]]) => level >= min).map(([grade]) => grade);

export const chunksNeeded = (mold, parts) => Math.max(1, Math.ceil(mold.bulk)) + parts.reduce((sum, p) => sum + (p.chunks ?? 0), 0);

/**
 * Cost in copper. Basic metal: the mold's price. Special metal: the PF2e price of that material weapon
 * (material price x (1 + bulk/10), bulk at least 1), with the chunks counting toward it.
 */
export function cost(mold, metal, grade, result, parts) {
    const def = METALS[metal];
    if (!def?.special) return { total: mold.price, chunks: 0, chunkValue: 0, copper: mold.price };
    const price = def.grades[grade][1];
    const bulk = Math.max(Math.floor(result.bulk), 1);
    const total = Math.round((price + (bulk * price) / 10) * 100);
    const chunks = chunksNeeded(mold, parts);
    const chunkValue = chunks * def.chunk.gp * 100;
    return { total, chunks, chunkValue, copper: Math.max(0, total - chunkValue) };
}

/** What is actually used up for a degree of success (0-3). Failures use nothing but time. */
export function spending(price, degree) {
    if (degree < 2) return { chunks: 0, copper: 0, made: false };
    if (degree === 2) return { chunks: price.chunks, copper: price.copper, made: true };
    if (price.chunks >= 2) return { chunks: price.chunks - 1, copper: price.copper, made: true, saved: "chunk" };
    return { chunks: price.chunks, copper: Math.ceil(price.copper * 0.75), made: true, saved: "gold" };
}

export const craftDC = (levelDC, parts) => levelDC + parts.length;

/** Rule elements for what traits cannot express */
export function ruleElements(result) {
    const rules = [];
    const { alloy } = result;
    if (alloy?.flat) rules.push({ key: "FlatModifier", selector: "{item|_id}-damage", value: alloy.flat, damageType: alloy.type });
    else if (alloy) rules.push({ key: "DamageDice", selector: "{item|_id}-damage", diceNumber: 1, dieSize: alloy.size, damageType: alloy.type });
    if (result.light) rules.push({ key: "TokenLight", value: { bright: result.light, dim: result.light * 2 } });
    for (const skill of result.skills) rules.push({ key: "FlatModifier", selector: skill.skill, type: "circumstance", value: skill.value });
    return rules;
}

/** The weapon item to create */
export function weaponSource({ mold, result, metal, grade, level, name, description, dc }) {
    const special = METALS[metal]?.special;
    const bow = mold.family === "bow";
    return {
        name, type: "weapon", img: mold.img,
        // what comes with the weapon (spell, actions) is created for whoever holds it, from this flag
        ...(result.grants.length ? { flags: { [MODULE_ID]: { enchant: { grants: result.grants, level, dc } } } } : {}),
        system: {
            category: mold.category, group: mold.group, baseItem: mold.baseItem,
            damage: { damageType: mold.damageType, dice: 1, die: result.die },
            bulk: { value: result.bulk },
            usage: { value: result.hands === "2" ? "held-in-two-hands" : result.hands === "1+" ? "held-in-one-plus-hands" : "held-in-one-hand" },
            traits: { rarity: "common", value: result.traits },
            range: result.range ?? null,
            reload: { value: mold.reload },
            ...(bow ? { expend: 1, ammo: { baseType: "arrows", builtIn: false, capacity: null } } : {}),
            price: { value: { cp: mold.price } },
            level: { value: level },
            material: special ? { type: metal, grade } : { type: null, grade: null },
            runes: { potency: 0, striking: 0, property: [] },
            description: { value: description },
            rules: ruleElements(result),
        },
    };
}

/** Turn a PF2e weapon (item source) into a mold: its traits are taken off and become points */
export function moldFromWeapon(source, id) {
    const s = source?.system ?? {};
    const family = GROUP_FAMILY[s.group];
    if (source?.type !== "weapon" || !family || !DICE.includes(s.damage?.die)) return null;
    const usage = s.usage?.value ?? "";
    const hands = usage.includes("one-plus") ? "1+" : usage.includes("two") ? "2" : "1";
    const fixed = [];
    let budget = 0;
    for (const value of s.traits?.value ?? []) {
        if (value in TRAIT_COSTS) budget += TRAIT_COSTS[value];
        else fixed.push(value);
    }
    const p = s.price?.value ?? {};
    const price = (p.pp ?? 0) * 1000 + (p.gp ?? 0) * 100 + (p.sp ?? 0) * 10 + (p.cp ?? 0);
    const limit = dieIndex(hands === "2" ? "d12" : "d8");
    return {
        id, custom: true, name: source.name, img: source.img, category: s.category ?? "martial", group: s.group, family,
        baseItem: s.baseItem ?? null, die: s.damage.die, damageType: s.damage.damageType, hands,
        bulk: s.bulk?.value ?? 1, price, budget, maxDie: DICE[Math.max(dieIndex(s.damage.die), limit)],
        traits: fixed, range: s.range ?? null, reload: s.reload?.value ?? null,
    };
}

/** Damage dice of the once-a-day wave at an item level */
export const waveDice = (level) => Math.max(1, Math.ceil(level / 2));
