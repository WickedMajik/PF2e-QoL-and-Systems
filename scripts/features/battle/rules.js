/** Battle Effects: pure rules (no Foundry globals). */

export const DEGREES = ["criticalSuccess", "success", "failure", "criticalFailure"];
export const WHEN = ["turnStart", "turnEnd", "roundStart", "manual"];
export const TARGETS = ["all", "pcs", "enemies", "choose"];
export const CHECKS = ["none", "fortitude", "reflex", "will", "flat"];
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

/** "sickened 1, prone" <-> [{slug:"sickened",value:1},{slug:"prone",value:null}] */
export function parseConditions(input) {
    const out = [];
    for (const part of text(input).toLowerCase().split(",")) {
        const m = part.trim().match(/^([a-z][a-z -]*?)\s*(\d+)?$/);
        if (!m) continue;
        const slug = m[1].trim().replace(/\s+/g, "-");
        if (!CONDITIONS.includes(slug) || out.some((c) => c.slug === slug)) continue;
        out.push({ slug, value: VALUED.has(slug) ? int(m[2] ?? 1, 1, 9, 1) : null });
    }
    return out;
}
export const formatConditions = (list) => (list ?? []).map((c) => (c.value ? `${c.slug} ${c.value}` : c.slug)).join(", ");

/** Fill every field with a legal value. Used for presets, stored effects and the editor form. */
export function normalize(raw = {}) {
    const base = basicOutcomes();
    const outcomes = {};
    for (const d of DEGREES) {
        const o = raw.outcomes?.[d] ?? {};
        const mult = Number(o.mult ?? base[d].mult);
        outcomes[d] = {
            mult: MULTS.includes(mult) ? mult : base[d].mult,
            conditions: Array.isArray(o.conditions) ? o.conditions : parseConditions(o.conditions),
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
        every: int(raw.every, 1, 20, 1),
        duration: int(raw.duration, 0, 100, 0),
        check: { type: pick(raw.check?.type, CHECKS, "none"), dc: int(raw.check?.dc, 0, 60, 0) },
        damage: cleanFormula(raw.damage),
        damageType: pick(raw.damageType, DAMAGE_TYPES, "bludgeoning"),
        outcomes,
        avoid: {
            label: text(raw.avoid?.label),
            rounds: int(raw.avoid?.rounds, 0, 50, 0),
            con: !!raw.avoid?.con,
        },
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

/** Rounds left that a creature can avoid the effect. Infinity when unlimited. */
export function avoidLimit(def, conMod = 0) {
    if (!def.avoid.rounds) return Infinity;
    return Math.max(1, def.avoid.rounds + (def.avoid.con ? conMod : 0));
}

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

/** Combatants ({id, alliance, defeated, hidden}) affected by an active effect */
export function targetsOf(active, combatants) {
    const { def, chosen } = active;
    return combatants.filter((c) => !c.defeated && isTargetType(def, c) && (def.target !== "choose" || chosen?.includes(c.id)));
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
    return !isExpired(active, event.round) && firesInRound(active, event.round);
}

/** Rule elements for the effect item of a passive battle effect */
export function passiveRules(def) {
    const bonuses = def.bonuses.map((b) => ({ key: "FlatModifier", selector: b.selector, type: b.type, value: b.value, label: def.name }));
    return [...bonuses, ...(parseRules(def.rules) ?? [])];
}
