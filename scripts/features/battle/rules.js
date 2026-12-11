/** Battle Effects: pure rules (no Foundry globals). */

export const DEGREES = ["criticalSuccess", "success", "failure", "criticalFailure"];
export const WHEN = ["turnStart", "turnEnd", "roundStart", "roundEnd", "spellCast", "attack", "manual"];
/** Events caused by one creature's action; these can be narrowed to a trait of the spell or attack */
export const ACTION_WHEN = ["spellCast", "attack"];
export const TARGETS = ["all", "pcs", "enemies", "choose"];
export const SAVES = ["fortitude", "reflex", "will"];
export const SKILLS = ["acrobatics", "arcana", "athletics", "crafting", "deception", "diplomacy", "intimidation", "medicine", "nature", "occultism", "performance", "religion", "society", "stealth", "survival", "thievery"];
export const CHECKS = ["none", ...SAVES, "perception", ...SKILLS, "flat"];
export const AVOID_RESULTS = ["avoid", "immune"];
export const MAX_AVOIDS = 3;
export const VISIBILITY = ["hidden", "brief", "full"];
export const KINDS = ["trigger", "passive"];
export const MULTS = [0, 0.5, 1, 2];
export const DAMAGE_TYPES = ["acid", "bleed", "bludgeoning", "cold", "electricity", "fire", "force", "mental", "piercing", "poison", "slashing", "sonic", "spirit", "vitality", "void", "healing"];
export const CONDITIONS = ["blinded", "clumsy", "concealed", "confused", "dazzled", "deafened", "drained", "enfeebled", "fascinated", "fatigued", "fleeing", "frightened", "grabbed", "immobilized", "off-guard", "prone", "quickened", "sickened", "slowed", "stunned", "stupefied"];
export const VALUED = new Set(["clumsy", "doomed", "drained", "enfeebled", "frightened", "sickened", "slowed", "stunned", "stupefied"]);
export const SELECTORS = ["attack-roll", "strike-attack-roll", "spell-attack-roll", "spell-dc", "class-dc", "ac", "saving-throw", "fortitude", "reflex", "will", "perception", "skill-check", "damage", "all-speeds"];
export const BONUS_TYPES = ["status", "circumstance", "item", "untyped"];

const pick = (v, list, fallback) => (list.includes(v) ? v : fallback);
const int = (v, min, max, fallback) => {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) && v !== "" && v !== null ? Math.min(max, Math.max(min, n)) : fallback;
};
const text = (v) => String(v ?? "").trim();

/** Dice and flat numbers only, or "auto" (scales with party level). Anything else becomes empty. */
export function cleanFormula(v) {
    const s = text(v).toLowerCase().replace(/\s+/g, "");
    if (s === "auto") return s;
    return /^(\d+(d\d+)?)([+-]\d+(d\d+)?)*$/.test(s) ? s : "";
}

export const basicOutcomes = () => ({
    criticalSuccess: { mult: 0, conditions: [], persistent: "" },
    success: { mult: 0.5, conditions: [], persistent: "" },
    failure: { mult: 1, conditions: [], persistent: "" },
    criticalFailure: { mult: 2, conditions: [], persistent: "" },
});

const condition = (slug, value) => ({ kind: "condition", slug, value: VALUED.has(slug) ? int(value ?? 1, 1, 9, 1) : null, uuid: "", name: "", img: "" });

/** One entry of a conditions/effects list; null when it is not usable */
export function cleanEntry(e) {
    if (!e || typeof e !== "object") return null;
    if (e.kind === "effect") return e.uuid ? { kind: "effect", slug: text(e.slug), value: null, uuid: text(e.uuid), name: text(e.name) || "Effect", img: text(e.img) } : null;
    const slug = text(e.slug);
    if (!slug || slug === "persistent-damage") return null;
    const valued = VALUED.has(slug) || Number(e.value) > 0;
    return { kind: "condition", slug, value: valued ? int(e.value ?? 1, 1, 9, 1) : null, uuid: text(e.uuid), name: text(e.name), img: text(e.img) };
}

const sameEntry = (a, b) => a.kind === b.kind && (a.kind === "effect" ? a.uuid === b.uuid : a.slug === b.slug);

/** Accepts a stored list, its JSON text (editor) or "sickened 1, prone" (presets and old data) */
export function parseConditions(input) {
    let list = input;
    if (typeof input === "string" && input.trim().startsWith("[")) {
        try { list = JSON.parse(input); } catch { list = []; }
    } else if (!Array.isArray(input)) {
        list = text(input).toLowerCase().split(",").map((part) => {
            const m = part.trim().match(/^([a-z][a-z -]*?)\s*(\d+)?$/);
            const slug = m?.[1].trim().replace(/\s+/g, "-");
            return CONDITIONS.includes(slug) ? condition(slug, m[2]) : null;
        });
    }
    const out = [];
    for (const raw of list) {
        const entry = cleanEntry(raw);
        if (entry && !out.some((c) => sameEntry(c, entry))) out.push(entry);
    }
    return out;
}

export const titleCase = (slug) => String(slug).replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
export const entryLabel = (e) => `${e.name || titleCase(e.slug)}${e.value ? ` ${e.value}` : ""}`;
export const formatConditions = (list) => (list ?? []).map(entryLabel).join(", ");

/** "Undead, construct" -> ["undead","construct"] */
export const parseTraits = (input) => (Array.isArray(input) ? input : text(input).split(",")).map((x) => text(x).toLowerCase().replace(/\s+/g, "-")).filter(Boolean);

/** Up to three ways out. A button text is what makes an entry exist. */
export function normalizeAvoids(raw) {
    const list = Array.isArray(raw.avoids) ? raw.avoids : raw.avoids ? Object.values(raw.avoids) : raw.avoid ? [raw.avoid] : [];
    return list
        .map((a) => ({
            label: text(a?.label),
            actions: int(a?.actions, 0, 3, 0),
            check: pick(a?.check, CHECKS, "none"),
            dc: int(a?.dc, 0, 60, 0),
            rounds: int(a?.rounds, 0, 50, 0),
            con: !!a?.con,
            result: pick(a?.result, AVOID_RESULTS, "avoid"),
        }))
        .filter((a) => a.label)
        .slice(0, MAX_AVOIDS);
}

/** Fill every field with a legal value. Used for presets, stored effects and the editor form. */
export function normalize(raw = {}) {
    const base = basicOutcomes();
    const outcomes = {};
    for (const d of DEGREES) {
        const o = raw.outcomes?.[d] ?? {};
        const mult = Number(o.mult ?? base[d].mult);
        outcomes[d] = {
            mult: MULTS.includes(mult) ? mult : base[d].mult,
            conditions: parseConditions(o.conditions),
            persistent: cleanFormula(o.persistent),
        };
    }
    return {
        id: text(raw.id),
        name: text(raw.name) || "Battle effect",
        img: text(raw.img) || "icons/svg/hazard.svg",
        description: text(raw.description),
        visibility: pick(raw.visibility, VISIBILITY, "brief"),
        kind: pick(raw.kind, KINDS, "trigger"),
        target: pick(raw.target, TARGETS, "all"),
        random: int(raw.random, 0, 20, 0),
        when: pick(raw.when, WHEN, "turnStart"),
        triggerText: text(raw.triggerText).slice(0, 120),
        every: int(raw.every, 1, 20, 1),
        duration: int(raw.duration, 0, 100, 0),
        check: { type: pick(raw.check?.type, CHECKS, "none"), dc: int(raw.check?.dc, 0, 60, 0) },
        damage: cleanFormula(raw.damage),
        damageType: pick(raw.damageType, DAMAGE_TYPES, "bludgeoning"),
        outcomes,
        avoids: normalizeAvoids(raw),
        onlyTraits: parseTraits(raw.onlyTraits),
        exceptTraits: parseTraits(raw.exceptTraits),
        skipAirborne: !!raw.skipAirborne,
        actionTrait: parseTraits(raw.actionTrait)[0] ?? "",
        grants: parseConditions(raw.grants),
        bonuses: (raw.bonuses ?? [])
            .map((b) => ({ selector: pick(b.selector, SELECTORS, ""), type: pick(b.type, BONUS_TYPES, "status"), value: int(b.value, -20, 20, 0) }))
            .filter((b) => b.selector && b.value),
        rules: text(raw.rules),
    };
}

/** Extra rule elements typed by the GM: a JSON object or array. Returns null when the text is not valid. */
export function parseRules(input) {
    const s = text(input);
    if (!s) return [];
    try {
        const v = JSON.parse(s);
        const list = Array.isArray(v) ? v : [v];
        return list.every((r) => r && typeof r === "object" && typeof r.key === "string") ? list : null;
    } catch {
        return null;
    }
}

/** Flat field names from the editor ("outcomes.success.mult") to a nested raw object */
export function fromForm(data) {
    const raw = {};
    for (const [path, value] of Object.entries(data)) {
        const keys = path.split(".");
        let node = raw;
        for (const k of keys.slice(0, -1)) node = node[k] ??= {};
        node[keys.at(-1)] = value;
    }
    if (raw.bonuses && !Array.isArray(raw.bonuses)) raw.bonuses = Object.values(raw.bonuses);
    return normalize(raw);
}

export const autoFormula = (level) => `${Math.max(1, Math.ceil((Number(level) || 1) / 2))}d6`;
export const resolveFormula = (formula, level) => (formula === "auto" ? autoFormula(level) : formula);

/** How many times a creature can use a way out. Infinity when unlimited. */
export function avoidLimit(option, conMod = 0) {
    if (!option.rounds) return Infinity;
    return Math.max(1, option.rounds + (option.con ? conMod : 0));
}

export const shiftDegree = (d, step) => DEGREES[Math.min(3, Math.max(0, DEGREES.indexOf(d) - step))];

/** Degree of success of a flat check (or any d20 total) */
export function degree(total, die, dc) {
    let d = total >= dc + 10 ? 3 : total >= dc ? 2 : total <= dc - 10 ? 0 : 1;
    if (die === 20) d = Math.min(3, d + 1);
    if (die === 1) d = Math.max(0, d - 1);
    return ["criticalFailure", "failure", "success", "criticalSuccess"][d];
}

export function isTargetType(def, who) {
    if (def.target === "pcs") return who.alliance === "party";
    if (def.target === "enemies") return who.alliance === "opposition";
    return true;
}

/** Trait and height filters */
export function isExempt(def, who) {
    const traits = who.traits ?? [];
    if (def.onlyTraits?.length && !def.onlyTraits.some((x) => traits.includes(x))) return true;
    if (def.exceptTraits?.some((x) => traits.includes(x))) return true;
    return !!def.skipAirborne && who.airborne === true;
}

/** Combatants ({id, uuid, alliance, defeated, traits, airborne}) affected by an active effect */
export function targetsOf(active, combatants) {
    const { def, chosen, immune } = active;
    return combatants.filter((c) => !c.defeated && isTargetType(def, c) && !isExempt(def, c)
        && (def.target !== "choose" || chosen?.includes(c.id)) && !immune?.[c.uuid]);
}

export function randomSubset(list, n, rng = Math.random) {
    if (!n || n >= list.length) return list;
    const pool = [...list];
    const out = [];
    while (out.length < n) out.push(...pool.splice(Math.floor(rng() * pool.length), 1));
    return out;
}

/** Does a "every N rounds" effect fire in this round? Counted from the round it started. */
export function firesInRound(active, round) {
    const start = active.start || 1;
    return round >= start && (round - start) % active.def.every === 0;
}

export const isExpired = (active, round) => active.def.duration > 0 && !!active.start && round >= active.start + active.def.duration;

/** Does the effect fire for this event? event: {type: "turnStart"|"turnEnd"|"roundStart", round} */
export function fires(active, event) {
    const { def } = active;
    if (def.kind !== "trigger" || def.when !== event.type) return false;
    if (def.actionTrait && ACTION_WHEN.includes(def.when) && !event.traits?.includes(def.actionTrait)) return false;
    return !isExpired(active, event.round) && firesInRound(active, event.round);
}

/** Rule elements for the effect item of a passive battle effect */
export function passiveRules(def) {
    const bonuses = def.bonuses.map((b) => ({ key: "FlatModifier", selector: b.selector, type: b.type, value: b.value, label: def.name }));
    return [...bonuses, ...(parseRules(def.rules) ?? [])];
}
