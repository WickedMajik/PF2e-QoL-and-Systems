/** Alchemy rules (pure, no Foundry globals): what a base ingredient plus modifiers turn into. */
import { MODULE_ID } from "../../config.js";
import {
    BOMB_IMG, BOMB_PRICE, BUFFS, DIE, ELIXIR_PRICE, HEAL, HEAL_IMG, INGREDIENT_PRICE, INGREDIENTS, MODIFIERS_BY_RANK, ROLES, SLOW, TEMP_HP, TIER_LEVELS, TIER_RANK, WARD_BONUS,
} from "./data.js";

export const slotLimit = (rank) => MODIFIERS_BY_RANK[Math.max(0, Math.min(4, rank))];
/** The highest tier a character of this level can find or brew */
export const tierFor = (level) => TIER_LEVELS.filter((l) => l <= level).length;
export const tierLevel = (tier) => TIER_LEVELS[tier - 1];
export const resonant = (base, mod) => mod.tags.some((tag) => base.tags.includes(tag));
/** Items made by a brew, by degree of success (0 critical failure to 3 critical success) */
export const yieldFor = (degree) => [0, 0, 2, 3][degree] ?? 0;
/** Ingredients found by Gather Ingredients, by degree of success */
export const gatherCount = (degree) => [0, 0, 2, 3][degree] ?? 0;
export const craftDC = (levelDC, result) => levelDC + result.paying;

/** Random ingredients of a category at the highest tier the level allows. `rng` returns [0, 1). */
export function gatherPick(category, level, degree, rng = Math.random) {
    const pool = INGREDIENTS.filter((i) => i.category === category);
    const tier = Math.max(1, tierFor(level));
    return Array.from({ length: gatherCount(degree) }, () => ({ id: pool[Math.floor(rng() * pool.length)].id, tier }));
}

/** Group picks by ingredient and tier: [{id, tier, count}] */
export function tally(picks) {
    const found = new Map();
    for (const { id, tier } of picks) {
        const key = `${id}:${tier}`;
        found.set(key, { id, tier, count: (found.get(key)?.count ?? 0) + 1 });
    }
    return [...found.values()];
}

/**
 * @param base the base ingredient definition (or null)
 * @param mods modifier definitions
 * @param {{tier: number, rank: number, level: number}} who tier of the base ingredient, Crafting rank, character level
 * @returns {{kind, tier, itemLevel, paying, errors: {code, data}[], profile}}
 */
export function compute(base, mods, { tier, rank, level }) {
    const errors = [];
    const fail = (code, data = {}) => errors.push({ code, data });
    const result = { kind: base?.kind ?? null, tier, itemLevel: tierLevel(tier), paying: 0, errors, profile: null, resonant: [] };
    if (!base || ROLES[base.category] !== "base") { fail("NoBase"); return result; }
    if (rank < 1) fail("Untrained");
    if (level < tierLevel(tier)) fail("Level", { level: tierLevel(tier) });
    else if (rank < TIER_RANK[tier - 1]) fail("Rank", { rank: ["", "trained", "expert", "master"][TIER_RANK[tier - 1]] });
    if (mods.length > slotLimit(rank)) fail("Slots", { max: slotLimit(rank) });

    const effects = new Set();
    for (const m of mods) {
        if (m.role !== "modifier") { fail("NotModifier", { name: m.name }); continue; }
        if (!m.for.includes(base.kind)) fail("WrongKind", { name: m.name });
        if (effects.has(m.effect)) fail("Twice", { name: m.name });
        effects.add(m.effect);
        if (base.kind === "bomb" && base.extra === m.effect) fail("Redundant", { name: m.name });
        if (resonant(base, m)) result.resonant.push(m.id); else result.paying++;
    }

    if (base.kind === "bomb") {
        const step = DIE.indexOf(base.die) - result.paying;
        if (step < 0) fail("Weak");
        const has = (e) => base.extra === e || effects.has(e);
        const n = tier;
        result.profile = {
            element: base.element, dice: n, die: DIE[Math.max(0, step)], bonus: n - 1,
            persistent: has("persistent") ? n : 0, splash: effects.has("burst") ? n * 2 : n, radius: effects.has("burst") ? 10 : 5,
            range: effects.has("range") ? 40 : 20, ghost: effects.has("ghost"),
            notes: ["offguard", "slow", "dazzle", "ghost"].filter(has).map((code) => ({ code, data: { feet: SLOW[tier - 1] } })),
        };
    } else if (base.kind === "heal") {
        result.profile = { formula: HEAL[tier - 1], tempHP: effects.has("vigor") ? TEMP_HP[tier - 1] : 0, ward: effects.has("ward") ? WARD_BONUS[tier - 1] : 0 };
    } else if (base.kind === "buff") {
        const buff = BUFFS[base.buff];
        const long = effects.has("linger");
        result.profile = {
            buff: base.buff, selector: buff.selector, type: buff.type, bonus: buff.bonus[tier - 1],
            unit: long ? "hours" : buff.unit, value: long ? (buff.unit === "minutes" ? 1 : 6) : buff.value,
            ward: effects.has("ward") ? WARD_BONUS[tier - 1] : 0,
        };
    }
    return result;
}

/** The rule elements and duration of the effect an elixir gives when drunk, or null when it has none */
export function effectRules(result) {
    const p = result.profile;
    if (!p || result.kind === "bomb") return null;
    const rules = [];
    if (result.kind === "buff") rules.push({ key: "FlatModifier", selector: p.selector, type: p.type, value: p.bonus, slug: "wm-alchemy-bonus" });
    if (p.ward) rules.push({ key: "FlatModifier", selector: "saving-throw", type: "item", value: p.ward, predicate: [{ or: ["item:trait:disease", "item:trait:poison"] }], slug: "wm-alchemy-ward" });
    if (p.tempHP) rules.push({ key: "TempHP", value: p.tempHP });
    return rules.length ? { rules, duration: result.kind === "buff" ? { value: p.value, unit: p.unit } : { value: 10, unit: "minutes" } } : null;
}

/** Riders that become an effect on the target when the bomb hits (the others are notes only) */
export const RIDER_CODES = ["offguard", "dazzle", "slow"];
const CONDITION = { offguard: "Compendium.pf2e.conditionitems.Item.AJh5ex99aV6VTggg", dazzle: "Compendium.pf2e.conditionitems.Item.TkIyaNPgTZFBCCuh" };
const RIDER_IMG = {
    offguard: "systems/pf2e/icons/equipment/alchemical-items/alchemical-bombs/bottled-lightning.webp",
    dazzle: "icons/commodities/materials/bowl-powder-yellow.webp",
    slow: "systems/pf2e/icons/equipment/alchemical-items/alchemical-bombs/frost-vial.webp",
};
/** The effect a rider puts on a target: rule elements and a duration of one round (the official bombs' own effects expire the same way) */
export function riderEffect(code, feet = 5) {
    if (!RIDER_CODES.includes(code)) return null;
    const rules = code === "slow"
        ? [{ key: "FlatModifier", selector: "all-speeds", type: "status", value: -Math.abs(feet), slug: "wm-alchemy-slow" }]
        : [{ key: "GrantItem", uuid: CONDITION[code] }];
    return { rules, duration: { value: 1, unit: "rounds" }, img: RIDER_IMG[code], level: 1 };
}

export const priceOf = (kind, tier) => (kind === "bomb" ? BOMB_PRICE : ELIXIR_PRICE)[tier - 1];

/**
 * The item a brew creates. Elixirs carry the effect they give in the flag `alchemy.effect`; the module applies it
 * when the elixir is used. `notes` maps a rider code to its text.
 */
export function itemSource(result, { name, description, notes = {}, quantity = 1 }) {
    const p = result.profile;
    const flags = { [MODULE_ID]: { alchemy: { kind: result.kind, tier: result.tier } } };
    if (result.kind === "bomb") flags[MODULE_ID].alchemy.riders = p.notes.filter((n) => RIDER_CODES.includes(n.code)).map((n) => ({ code: n.code, feet: n.data?.feet }));
    const common = { level: { value: result.itemLevel }, quantity, bulk: { value: 0.1 }, price: { value: { gp: priceOf(result.kind, result.tier) } }, description: { value: description } };
    if (result.kind === "bomb") {
        return {
            name, type: "weapon", img: BOMB_IMG[p.element], flags,
            system: {
                ...common, category: "martial", group: "bomb", baseItem: "alchemical-bomb", bonus: { value: p.bonus }, bonusDamage: { value: 0 }, expend: 1, range: p.range,
                damage: { damageType: p.element, dice: p.dice, die: p.die, ...(p.persistent ? { persistent: { faces: null, number: p.persistent, type: p.element } } : {}) },
                splashDamage: { value: p.splash }, usage: { canBeAmmo: false, value: "held-in-one-hand" },
                traits: { rarity: "common", value: ["alchemical", "bomb", "consumable", p.element, "splash"] },
                rules: p.notes.map((n) => ({ key: "Note", selector: "{item|_id}-damage", text: notes[n.code] ?? n.code })),
            },
        };
    }
    const effect = effectRules(result);
    const img = result.kind === "buff" ? BUFFS[p.buff].img : HEAL_IMG;
    if (effect) flags[MODULE_ID].alchemy.effect = { ...effect, img, level: result.itemLevel };
    return {
        name, type: "consumable", img, flags,
        system: {
            ...common, category: "elixir", usage: { value: "held-in-one-hand" }, uses: { autoDestroy: true, max: 1, value: 1 },
            damage: result.kind === "heal" ? { formula: p.formula, kind: "healing", type: "untyped" } : null,
            traits: { rarity: "common", value: ["alchemical", "consumable", "elixir", ...(result.kind === "heal" ? ["healing"] : [])] },
        },
    };
}

/** An effect item for the actor, made from the flag an elixir carries */
export function effectSource(flag, { name, description }) {
    return {
        name, type: "effect", img: flag.img,
        system: {
            tokenIcon: { show: true }, duration: { value: flag.duration.value, unit: flag.duration.unit, expiry: "turn-start", sustained: false },
            level: { value: flag.level }, rules: flag.rules, description: { value: description }, start: { value: 0, initiative: null },
        },
    };
}

/** An ingredient as an equipment item. The tier decides its level. */
export function ingredientSource(def, tier, { quantity = 1, name, description }) {
    return {
        name, type: "equipment", img: def.img,
        system: {
            level: { value: tierLevel(tier) }, quantity, bulk: { value: 0.1 }, price: { value: { gp: INGREDIENT_PRICE[tier - 1] } },
            traits: { rarity: "common", value: [] }, description: { value: description }, rules: [],
        },
        flags: { [MODULE_ID]: { ingredient: { id: def.id, tier } } },
    };
}
