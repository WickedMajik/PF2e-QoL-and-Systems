/**
 * Pure logic of the Dig feature: values, budgets and random draws. No Foundry globals in here,
 * so it can be tested on its own. Randomness comes from an `rng` function returning [0, 1).
 */
import {
    ARTIFACT_ADJECTIVES, ITEMS_BY_DEGREE, ROLL_RULES, ARTIFACT_OBJECTS, ARTIFACT_TIERS, DC_BY_LEVEL, DEGREE_MULTIPLIER, DOCUMENT_SUBJECTS,
    DOCUMENT_TIERS, ARTIFACT_RARITY_LABEL, DOCUMENT_RARITY_LABEL, EARN_INCOME, EQUIPMENT_TYPES, EXCLUDED_TRAITS, FOCUS_OPTIONS, INCOME_RANKS, BOOST, RARITY_WEIGHTS, TREASURE_PER_LEVEL,
} from "./data.js";

export const levelDC = (level) => DC_BY_LEVEL[Math.clamp?.(level, 0, 25) ?? Math.min(25, Math.max(0, level))] ?? 14;

/** Interpolates the treasure table for levels outside 1-20 */
export function treasureForLevel(level) {
    const l = Math.min(20, Math.max(1, Math.round(level)));
    return TREASURE_PER_LEVEL[l];
}

/**
 * The value (gp) of one plain success. A party gets about one level's treasure over `digsPerLevel` successful digs
 * where every participant succeeds once, so unit = treasure / (partySize * digsPerLevel), scaled by `multiplier`.
 * The table is for 4 characters, so it is scaled by partySize / 4 first.
 */
export function valueUnit({ level, partySize, digsPerLevel = 8, multiplier = 1, basis = "income", incomeRank = "expert", incomeMultiplier = 4 }) {
    if (basis === "income") return incomeUnit({ level, rank: incomeRank, multiplier: incomeMultiplier });
    const size = Math.max(1, partySize);
    const perPartyLevel = treasureForLevel(level) * (size / 4);
    return (perPartyLevel / (size * Math.max(1, digsPerLevel))) * multiplier;
}

/** One plain success = a day of Earn Income at task level = dig level, times a multiplier */
export function incomeUnit({ level, rank = "expert", multiplier = 4 }) {
    const row = EARN_INCOME[Math.min(20, Math.max(0, Math.round(level)))];
    const col = Math.max(0, INCOME_RANKS.indexOf(rank));
    return row[col] * multiplier;
}

export const degreeValue = (degree, unit) => unit * (DEGREE_MULTIPLIER[degree] ?? 0);

/** Degree of success from a total and a DC (used for sanity checks only; the roll's own degree is trusted) */
export function degreeFor(total, dc, natural) {
    let degree = total >= dc + 10 ? 3 : total >= dc ? 2 : total <= dc - 10 ? 0 : 1;
    if (natural === 20) degree = Math.min(3, degree + 1);
    if (natural === 1) degree = Math.max(0, degree - 1);
    return degree;
}

/* ---------- coins ---------- */

export const coinsToGold = (c = {}) => (c.pp ?? 0) * 10 + (c.gp ?? 0) + (c.sp ?? 0) / 10 + (c.cp ?? 0) / 100;

/** Gold to a coin object with whole numbers (copper precision) */
export function goldToCoins(gold) {
    let cp = Math.round(Math.max(0, gold) * 100);
    const gp = Math.floor(cp / 100);
    cp -= gp * 100;
    const sp = Math.floor(cp / 10);
    cp -= sp * 10;
    return { gp, sp, cp };
}

/** Round a gp value to something that looks like a price */
export function niceGold(gold) {
    if (gold >= 1000) return Math.round(gold / 50) * 50;
    if (gold >= 100) return Math.round(gold / 5) * 5;
    if (gold >= 10) return Math.round(gold);
    return Math.max(0.1, Math.round(gold * 10) / 10);
}

/* ---------- random helpers ---------- */

export function weightedPick(entries, getWeight, rng = Math.random) {
    let total = 0;
    for (const e of entries) total += Math.max(0, getWeight(e));
    if (total <= 0) return null;
    let roll = rng() * total;
    for (const e of entries) {
        roll -= Math.max(0, getWeight(e));
        if (roll < 0) return e;
    }
    return entries.at(-1) ?? null;
}

const pick = (list, rng) => list[Math.floor(rng() * list.length) % list.length];

/* ---------- generated items ---------- */

export function makeArtifact(tier, unit, rng = Math.random) {
    const gp = tier.gp;
    return {
        kind: "artifact", tier: tier.key, gp, qty: 1, img: tier.img,
        name: `Ancient Artifact (${ARTIFACT_RARITY_LABEL[tier.key]})`,
    };
}

/** The same artifact tiers, paid out as slot machine tokens that belong to the roller */
export function makeTokens(tier) {
    return { kind: "token", tier: tier.key, tokens: tier.tokens, gp: 0, qty: 1, img: "icons/svg/coins.svg", name: `Skull Tokens (${ARTIFACT_RARITY_LABEL[tier.key]})` };
}

export function makeDocument(tier, unit, rng = Math.random) {
    const gp = tier.gp;
    return {
        kind: "document", tier: tier.key, gp, qty: 1, img: tier.img, points: tier.points,
        name: `Ancient Document (${DOCUMENT_RARITY_LABEL[tier.key]})`,
    };
}

/* ---------- the finds pool (compendium + folder items) ---------- */

const tierKeys = (mode) => (mode === "artifact" ? ARTIFACT_TIERS : DOCUMENT_TIERS).map((x) => x.key);

/**
 * Turn a raw pool entry plus the GM's saved settings into a usable find.
 * @param {{uuid: string, name: string, img: string, gp?: number, defaults?: object, source?: string}} entry
 * @param {object} cfg saved settings for this item: mode, tier, points, chance, once, enabled
 */
export function normalizeFind(entry, cfg = {}) {
    const d = entry.defaults ?? {};
    const mode = ["artifact", "document", "special"].includes(cfg.mode) ? cfg.mode : ["artifact", "document", "special"].includes(d.mode) ? d.mode : "special";
    let tier = null;
    let points = 0;
    if (mode !== "special") {
        const keys = tierKeys(mode);
        tier = keys.includes(cfg.tier) ? cfg.tier : keys.includes(d.tier) ? d.tier : keys[0];
        if (mode === "document") {
            const tierPoints = DOCUMENT_TIERS.find((x) => x.key === tier)?.points ?? 1;
            points = Math.max(0, Math.round(cfg.points ?? d.points ?? tierPoints));
        }
    }
    const chance = Math.min(100, Math.max(0, Number(cfg.chance ?? d.chance ?? 10)));
    return {
        uuid: entry.uuid, name: entry.name, img: entry.img, type: entry.type, source: entry.source ?? "world",
        gp: Math.max(0, entry.gp ?? 0), mode, tier, points,
        chance: Number.isFinite(chance) ? chance : 10,
        once: !!(cfg.once ?? d.once ?? false),
        enabled: cfg.enabled ?? true,
    };
}

/** Split normalized finds into what the draws use. Disabled finds are dropped. */
export function splitFinds(finds = []) {
    const tiered = { artifact: {}, document: {} };
    const special = [];
    for (const f of finds) {
        if (!f.enabled) continue;
        if (f.mode === "special") special.push(f);
        else (tiered[f.mode][f.tier] ??= []).push(f);
    }
    return { tiered, special };
}

/**
 * Roll the chance of every special find. A find with "once" that was found before is skipped.
 * @returns {object[]} items ready to deliver
 */
export function drawSpecial({ specials = [], found = [], max = 2, chanceFactor = 1, boostedDig = false, rng = Math.random }) {
    const foundSet = new Set(found);
    const hits = [];
    for (const s of specials) {
        if (!s.enabled || (s.once && foundSet.has(s.uuid))) continue;
        const r = rng() * 100;
        if (r < Math.min(100, s.chance * chanceFactor)) hits.push({ s, boost: boostedDig && r >= s.chance }); // boost: only found thanks to the fortune bar
    }
    hits.sort(() => rng() - 0.5);
    return hits.slice(0, Math.max(0, max)).map(({ s, boost }) => ({
        kind: "special", uuid: s.uuid, name: s.name, img: s.img, gp: s.gp, qty: 1, once: s.once, boost,
    }));
}

/** One artifact or document: from the pool when it has an entry for this tier, otherwise generated */
function makeTieredItem(kind, tier, tiered, rng) {
    const unit = 0;
    const entries = tiered?.[kind]?.[tier.key] ?? [];
    if (!entries.length) return kind === "artifact" ? makeArtifact(tier, unit, rng) : makeDocument(tier, unit, rng);
    const entry = entries[Math.floor(rng() * entries.length) % entries.length];
    const item = {
        kind, tier: tier.key, qty: 1, uuid: entry.uuid, name: entry.name, img: entry.img || tier.img,
        gp: tier.gp,
    };
    if (kind === "document") item.points = entry.points || tier.points;
    return item;
}

/* ---------- equipment pool ---------- */

/** Price of one unit in gp from a compendium index entry */
export function indexEntryGold(entry) {
    const price = entry.system?.price;
    if (!price?.value) return 0;
    return coinsToGold(price.value) / (price.per || 1);
}

/** Keep only entries that may be drawn and turn them into compact pool entries */
export function buildPool(index) {
    const pool = [];
    for (const e of index) {
        if (!EQUIPMENT_TYPES.includes(e.type)) continue;
        const rarity = e.system?.traits?.rarity ?? "common";
        if (!(rarity in RARITY_WEIGHTS.normal)) continue; // unique and anything unknown
        const traits = e.system?.traits?.value ?? [];
        if (traits.some((tr) => EXCLUDED_TRAITS.includes(tr))) continue;
        const gp = indexEntryGold(e);
        if (!(gp > 0)) continue;
        pool.push({ uuid: e.uuid, name: e.name, img: e.img, type: e.type, level: e.system?.level?.value ?? 0, rarity, gp });
    }
    return pool;
}

/** Sum focus choices into weight multipliers: each participant focusing on a group adds +1 to its multiplier */
export function focusMultipliers(focuses, locationMods = {}) {
    const mult = {};
    for (const f of FOCUS_OPTIONS) if (f.key !== "none") mult[f.key] = locationMods[f.key] ?? 1;
    for (const key of focuses) if (key in mult) mult[key] += 1;
    return mult;
}

/**
 * Draw equipment until the budget is used.
 * @returns {{items: object[], spent: number}}
 */
export function drawEquipment({ budget, pool, level, mult, bonus = false, maxOverLevel = 1, maxDraws = 8, rng = Math.random }) {
    const rarityWeights = bonus ? RARITY_WEIGHTS.bonus : RARITY_WEIGHTS.normal;
    const typeMult = (type) => {
        let m = 1;
        for (const f of FOCUS_OPTIONS) if (f.types?.includes(type)) m *= mult[f.key] ?? 1;
        return m;
    };
    const items = [];
    let remaining = budget;
    const minPrice = budget * 0.08;
    for (let i = 0; i < maxDraws; i++) {
        const candidates = pool.filter((p) => p.gp <= remaining && p.gp >= Math.min(minPrice, remaining) && p.level <= level + maxOverLevel);
        const chosen = weightedPick(
            candidates,
            (p) => rarityWeights[p.rarity] * typeMult(p.type) * 0.7 ** Math.max(0, level - p.level) * (0.5 + p.gp / Math.max(1, budget)),
            rng,
        );
        if (!chosen) break;
        items.push({ kind: "equipment", uuid: chosen.uuid, name: chosen.name, img: chosen.img, gp: chosen.gp, qty: 1, rarity: chosen.rarity, level: chosen.level, boost: bonus && chosen.rarity !== "common" });
        remaining -= chosen.gp;
    }
    return { items, spent: budget - remaining };
}

/**
 * Draw artifacts, documents and (optionally) equipment from the general budget.
 * @param {object} o
 * @param {number} o.budget gp to spend
 * @param {number} o.unit value unit
 * @param {object} o.weights base weights {artifact, document, equipment}
 * @param {object} o.mult focus multipliers (see focusMultipliers)
 */
export function drawGeneral({ budget, unit, weights, mult, pool = [], tiered = {}, level, maxOverLevel = 1, maxDraws = 12, boosted = false, equipmentIsBoost = true, rng = Math.random }) {
    const items = [];
    let remaining = budget;
    for (let i = 0; i < maxDraws; i++) {
        const kinds = [
            { kind: "artifact", weight: (weights.artifact ?? 0) * (mult.artifact ?? 1), tiers: ARTIFACT_TIERS },
            { kind: "document", weight: (weights.document ?? 0) * (mult.document ?? 1), tiers: DOCUMENT_TIERS },
        ].filter((k) => k.tiers.some((t) => t.cost * unit * 0.8 <= remaining));
        if ((weights.equipment ?? 0) > 0 && pool.length) kinds.push({ kind: "equipment", weight: weights.equipment });
        const kind = weightedPick(kinds, (k) => k.weight, rng);
        if (!kind) break;

        if (kind.kind === "equipment") {
            const got = drawEquipment({ budget: remaining, pool, level, mult, bonus: boosted, maxOverLevel, maxDraws: 1, rng });
            if (!got.items.length) { weights = { ...weights, equipment: 0 }; continue; }
            // gear only shows up in the general draw because of the boost (unless the GM gave it a base weight)
            for (const it of got.items) if (boosted && equipmentIsBoost) it.boost = true;
            items.push(...got.items);
            remaining -= got.spent;
            continue;
        }
        const tiers = kind.tiers.filter((t) => t.cost * unit * 0.8 <= remaining);
        const tier = weightedPick(tiers, (t) => t.weight * (boosted && t.cost >= BOOST.highTierCost ? BOOST.highTierFactor : 1), rng);
        if (!tier) break;
        const item = makeTieredItem(kind.kind, tier, tiered, rng);
        if (boosted && tier.cost >= BOOST.highTierCost) item.boost = true;
        if (item.gp > remaining) item.gp = Math.floor(remaining * 10) / 10; // random spread overshot the budget a little
        if (!(item.gp > 0)) continue;
        items.push(item);
        remaining -= item.gp;
    }
    return { items, spent: budget - remaining };
}

/** Merge identical equipment/arrays into stacks for display and delivery */
export function stackItems(items) {
    const out = [];
    for (const it of items) {
        const key = it.kind === "equipment" ? it.uuid : null;
        const found = key && out.find((o) => o.kind === "equipment" && o.uuid === key && !!o.boost === !!it.boost);
        if (found) found.qty += it.qty ?? 1;
        else out.push({ ...it });
    }
    return out;
}

/** The DC a participant rolls against: a focused dig is harder */
export const dcFor = (state, p) => (state.baseDc ?? 15) + (p.focus && p.focus !== "none" ? (state.focusBonus ?? 2) : 0);

/**
 * What one roll finds. Crit failure: nothing. Failure: one common find. Success: two finds. Crit success: two finds
 * with better odds for the higher tiers. Every tier has a fixed value. Resonator components (special finds) are
 * a third kind of find next to artifacts and documents, but only a success can find one.
 * @param {{specials: object[], found: Set<string>, left: number, taken: Set<string>}} [pool] special finds still available
 */
export function drawRoll({ degree, focus = "none", weights, mult = {}, tiered = {}, boosted = false, pool = null, tokens = false, rng = Math.random }) {
    const items = [];
    for (let i = 0; i < (ITEMS_BY_DEGREE[degree] ?? 0); i++) {
        const available = pool && pool.left > 0 && degree >= 2
            ? pool.specials.filter((x) => x.enabled && !(x.once && (pool.found.has(x.uuid) || pool.taken.has(x.uuid)))) : [];
        const kinds = [
            { kind: "artifact", tiers: ARTIFACT_TIERS, weight: (weights.artifact ?? 0) * (mult.artifact ?? 1) * (focus === "artifact" ? ROLL_RULES.focusKindFactor : 1) },
            { kind: "document", tiers: DOCUMENT_TIERS, weight: (weights.document ?? 0) * (mult.document ?? 1) * (focus === "document" ? ROLL_RULES.focusKindFactor : 1) },
            { kind: "component", weight: available.length ? (weights.component ?? 0) * (mult.component ?? 1) * (focus === "component" ? ROLL_RULES.focusKindFactor : 1) * (degree === 3 ? ROLL_RULES.critTierFactor : 1) : 0 },
        ];
        const kind = weightedPick(kinds, (k) => k.weight, rng) ?? kinds[0];
        if (kind.kind === "component") {
            const entry = weightedPick(available, (x) => Math.max(0.01, x.chance), rng);
            pool.left -= 1;
            pool.taken.add(entry.uuid);
            items.push({ kind: "special", uuid: entry.uuid, name: entry.name, img: entry.img, gp: entry.gp, qty: 1, once: entry.once });
            continue;
        }
        const tiers = degree === 1 ? kind.tiers.slice(0, 1) : kind.tiers; // a failure never finds more than common
        const tier = weightedPick(tiers, (t) => {
            if (t === kind.tiers[0]) return t.weight;
            return t.weight * (degree === 3 ? ROLL_RULES.critTierFactor : 1) * (boosted ? BOOST.highTierFactor : 1);
        }, rng);
        const item = tokens && kind.kind === "artifact" ? makeTokens(tier) : makeTieredItem(kind.kind, tier, tiered, rng);
        if (boosted && tier !== kind.tiers[0]) item.boost = true;
        items.push(item);
    }
    return items;
}

/** The whole dig: every roll finds its own items (artifacts, documents or Resonator components) */
export function resolveDig(session, cfg, pool, rng = Math.random) {
    const rolled = Object.values(session.participants).filter((p) => p.status === "rolled");
    const tokens = !!session.tokens;
    const boosted = !!session.boosted && !tokens; // with tokens the luck lives in the slot machine
    const { tiered, special } = splitFinds(cfg.finds ?? []);
    const mult = {};
    for (const k of ["artifact", "document", "component"]) mult[k] = session.location?.mods?.[k] ?? 1;
    const specialPool = { specials: special, found: new Set(cfg.found ?? []), left: Math.max(0, cfg.maxSpecial ?? 2), taken: new Set() };
    const weights = { component: 15, ...cfg.weights };

    const items = rolled.flatMap((p) => drawRoll({ degree: p.degree, focus: p.focus, weights, mult, tiered, boosted, pool: specialPool, tokens, rng })
        .map((item) => (item.kind === "token" ? { ...item, owner: p.id, ownerName: p.name } : item)));
    return { unit: 0, boosted, budgets: { general: 0, equipment: 0 }, items: stackItems(items), leftoverGp: 0 };
}
