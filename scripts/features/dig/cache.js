/**
 * Caches: every dig roll earns the roller 0 to 3 caches. A cache is opened later by the player, who makes a few choices
 * and gets one generated item. This file is pure (no Foundry globals) so it can be tested.
 */

export const CACHE_TIERS = ["common", "uncommon", "rare", "legendary"];

/** Kinds that can be generated right now */
export const CACHE_KINDS = ["weapon", "armor"];

/** Caches per degree of success: critical failure, failure, success, critical success */
export const CACHES_BY_DEGREE = [0, 1, 2, 3];

/** Base tier weights and how much each "luck step" multiplies a tier's weight */
export const TIER_WEIGHTS = { common: 65, uncommon: 25, rare: 9, legendary: 1 };
export const TIER_STEP_FACTOR = { common: 1, uncommon: 1.5, rare: 2.2, legendary: 3 };

/** Luck steps: success 1, critical success 2, +0.2 per proficiency rank, +0.5 equipment hunt, +1 boosted dig */
export function luckSteps({ degree, rank = 0, hard = false, boosted = false }) {
    return Math.max(0, degree - 1) + 0.2 * Math.max(0, rank) + (hard ? 0.5 : 0) + (boosted ? 1 : 0);
}

/** Chance of each tier, in percent (sums to 100) */
export function tierOdds(opts) {
    const steps = luckSteps(opts);
    const weights = Object.fromEntries(CACHE_TIERS.map((k) => [k, TIER_WEIGHTS[k] * TIER_STEP_FACTOR[k] ** steps]));
    const total = Object.values(weights).reduce((a, b) => a + b, 0);
    return Object.fromEntries(CACHE_TIERS.map((k) => [k, (weights[k] / total) * 100]));
}

export function rollTier(opts, rng = Math.random) {
    const odds = tierOdds(opts);
    let r = rng() * 100;
    for (const key of CACHE_TIERS) {
        r -= odds[key];
        if (r < 0) return key;
    }
    return "common";
}

/** Which cache kinds a focus choice leads to. Other focuses pick any kind. */
export function kindsForFocus(focus, available = CACHE_KINDS) {
    const wanted = { weapon: ["weapon"], armor: ["armor"] }[focus];
    const match = wanted?.filter((k) => available.includes(k));
    return match?.length ? match : available;
}

/** The caches one rolled participant earns */
export function rollCaches(p, { digId, boosted = false, kinds = CACHE_KINDS }, rng = Math.random) {
    const count = CACHES_BY_DEGREE[p.degree] ?? 0;
    const options = kindsForFocus(p.focus, kinds);
    const out = [];
    for (let n = 0; n < count; n++) {
        const kind = options[Math.floor(rng() * options.length)];
        const tier = rollTier({ degree: p.degree, rank: p.rank ?? 0, hard: p.mode === "hard", boosted }, rng);
        out.push({ id: `${digId}-${p.id}-${n}`, kind, tier, opened: false });
    }
    return out;
}

/** All caches of a dig, by actor id */
export function rollAllCaches(participants, opts, rng = Math.random) {
    const caches = {};
    for (const p of participants) {
        if (p.status !== "rolled") continue;
        const list = rollCaches(p, opts, rng);
        if (list.length) caches[p.id] = list;
    }
    return caches;
}

/* -------------------------------------------- */
/*  Seeded randomness (offers must not change when a window is reopened)  */
/* -------------------------------------------- */

function hashString(text) {
    let h = 1779033703 ^ text.length;
    for (let i = 0; i < text.length; i++) {
        h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
        h = (h << 13) | (h >>> 19);
    }
    return () => {
        h = Math.imul(h ^ (h >>> 16), 2246822507);
        h = Math.imul(h ^ (h >>> 13), 3266489909);
        return (h ^= h >>> 16) >>> 0;
    };
}

/** Deterministic random numbers in [0, 1) from a string */
export function seededRng(seed) {
    let a = hashString(String(seed))();
    return () => {
        a |= 0; a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Pick `count` different entries, deterministically from the seed */
export function seededSample(list, count, seed) {
    const rng = seededRng(seed);
    const pool = [...list];
    const out = [];
    while (out.length < count && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    return out;
}

/** What the opening window offers for a tier */
export const OFFERS = {
    //            bases offered, mods offered, mods that get attached
    common: { bases: 1, mods: 1, picks: 1 },
    uncommon: { bases: 3, mods: 2, picks: 1 },
    rare: { bases: 4, mods: 3, picks: 1 },
    legendary: { bases: 5, mods: 4, picks: 2 },
};

/** Item categories a player can pick from, per cache kind */
export const CATEGORIES = {
    weapon: ["simple", "martial", "advanced"],
    armor: ["unarmored", "light", "medium", "heavy"],
};
