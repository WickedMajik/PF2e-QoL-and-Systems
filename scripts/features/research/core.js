/**
 * Research: everything that touches Foundry. The full data (hidden topics, DCs, locked information) is kept as JSON in
 * a GM-only journal; players only ever receive a sanitized copy in a world setting. Players send actions over the module
 * socket and the active GM applies them.
 */
import { MODULE_ID, t as rootT } from "../../config.js";
import { emptyData, publicView, reduce } from "./state.js";

export const SOCKET = `module.${MODULE_ID}`;
const FLAG = "research";
export const t = (key, data) => rootT(`Research.${key}`, data);
export const hooks = { onChanged: () => {} };

const SKILL_SLUGS = ["acrobatics", "arcana", "athletics", "crafting", "deception", "diplomacy", "intimidation", "medicine", "nature", "occultism", "performance", "religion", "society", "stealth", "survival", "thievery", "perception"];

/* -------------------------------------------- */
/*  Storage                                     */
/* -------------------------------------------- */

export function registerSettings() {
    game.settings.register(MODULE_ID, "researchPublic", {
        scope: "world", config: false, type: Object, default: publicView(emptyData()),
        onChange: () => hooks.onChanged(),
    });
}

const journal = () => game.journal?.find((j) => j.getFlag(MODULE_ID, FLAG) !== undefined) ?? null;

export async function ensureJournal() {
    if (!game.user.isGM || journal()) return;
    await JournalEntry.create({
        name: "Research data (GM only, do not delete)",
        ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE },
        flags: { [MODULE_ID]: { [FLAG]: JSON.stringify(emptyData()) } },
    });
}

/** GM only: the full data */
export function getFull() {
    const raw = journal()?.getFlag(MODULE_ID, FLAG);
    if (!raw) return emptyData();
    try {
        return { ...emptyData(), ...JSON.parse(raw) };
    } catch (error) {
        console.error("PF2e WickedMajik | research data is unreadable", error);
        return emptyData();
    }
}

async function save(data) {
    await ensureJournal();
    const j = journal();
    // stored as a string so removed topics and checks really disappear (flag updates merge objects)
    await j.setFlag(MODULE_ID, FLAG, JSON.stringify(data));
    await game.settings.set(MODULE_ID, "researchPublic", publicView(data));
}

export const getPublic = () => game.settings.get(MODULE_ID, "researchPublic") ?? publicView(emptyData());

/** What the window draws: the GM sees (and edits) everything, players only the public copy */
export function viewData() {
    return game.user.isGM ? { full: getFull(), pub: publicView(getFull()) } : { full: null, pub: getPublic() };
}

/* -------------------------------------------- */
/*  Sending and applying actions                */
/* -------------------------------------------- */

export function registerSocket() {
    game.socket.on(SOCKET, (message) => {
        if (message?.type !== "research" || !game.user.isActiveGM) return;
        const user = game.users.get(message.userId);
        if (user) applyAction(message.action, user);
    });
}

export async function send(action) {
    if (game.user.isActiveGM) return applyAction(action, game.user);
    if (!game.users.activeGM) {
        ui.notifications.warn(t("Errors.NoGM"));
        return;
    }
    game.socket.emit(SOCKET, { type: "research", userId: game.user.id, action });
}

const tell = (user, key, data) => {
    if (user.id === game.user.id) ui.notifications.warn(t(`Errors.${key}`, data));
    else ChatMessage.create({ content: `<p>${t(`Errors.${key}`, data)}</p>`, whisper: [user.id], speaker: { alias: t("Title") } });
};

async function applyAction(action, user) {
    const ctx = {
        isGM: user.isGM,
        canControl: (actorId) => user.isGM || !!game.actors.get(actorId)?.testUserPermission(user, "OWNER"),
    };
    const data = getFull();
    let result;
    if (action.type === "study") result = await study(data, action, user, ctx);
    else result = reduce(data, action, ctx);
    if (!result) return;
    if (result.error) {
        console.warn(`PF2e WickedMajik | Research action ${action.type} refused: ${result.error}`);
        tell(user, result.error);
        return;
    }
    await save(result.data);
    if (action.type === "result") await announceRoll(result.data, action, result.outcome);
    return result;
}

/* -------------------------------------------- */
/*  Chat                                        */
/* -------------------------------------------- */

async function announceRoll(data, action, o) {
    const topic = data.topics[action.topicId];
    const check = topic?.checks.find((c) => c.id === action.checkId);
    const actor = game.actors.get(action.actorId);
    const effect = o.delta > 0 ? (o.gain > 0 ? t("Chat.Gain", { n: o.gain }) : t("Chat.Exhausted")) : o.delta < 0 ? (o.gain < 0 ? t("Chat.Lose") : t("Chat.LoseSafe")) : t("Chat.Nothing");
    const lines = [`<p><b>${esc(actor?.name)}</b> ${t("Chat.Researched")} <b>${esc(topic.name)}</b> (${esc(check?.label)}): ${t(`Degree.${o.degree}`)}. ${effect}</p>`];
    if (o.capped && o.gain > 0) lines.push(`<p><em>${t("Chat.Exhausted")}</em></p>`);
    if (o.newlyUnlocked > 0) lines.push(`<p class="pf2e-tweaks-unlock"><i class="fa-solid fa-unlock"></i> <b>${t("Chat.Unlocked")}</b></p>`);
    await ChatMessage.create({ content: `<div class="pf2e-tweaks-research-card">${lines.join("")}</div>`, speaker: { alias: t("Title") } });
}

async function announceStudy(data, action, actor, item, o) {
    const topic = data.topics[action.topicId];
    const lines = [`<p><b>${esc(actor.name)}</b> ${t("Chat.Studied")} <i>${esc(item.name)}</i> → <b>${esc(topic.name)}</b>: ${t("Chat.Gain", { n: o.gain })}${o.wasted ? ` ${t("Chat.Wasted", { n: o.wasted })}` : ""}</p>`];
    if (o.newlyUnlocked > 0) lines.push(`<p class="pf2e-tweaks-unlock"><i class="fa-solid fa-unlock"></i> <b>${t("Chat.Unlocked")}</b></p>`);
    await ChatMessage.create({ content: `<div class="pf2e-tweaks-research-card">${lines.join("")}</div>`, speaker: { alias: t("Title") } });
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/* -------------------------------------------- */
/*  Documents                                   */
/* -------------------------------------------- */

export const documentPoints = (item) => {
    const doc = item?.flags?.[MODULE_ID]?.document ?? item?.getFlag?.(MODULE_ID, "document");
    const n = Number(doc?.points);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
};

/** Read a document: its points go to the chosen topic (up to the GM's cap) and one copy is used up */
async function study(data, action, user, ctx) {
    const actor = game.actors.get(action.actorId);
    const item = actor?.items?.get(action.itemId);
    if (!actor || !item || !ctx.canControl(actor.id)) return { error: "NotAllowed" };
    const points = documentPoints(item);
    if (!points) return { error: "NotDocument" };
    const result = reduce(data, { type: "docPoints", topicId: action.topicId, points }, ctx);
    if (result.error) return result;
    const quantity = Number(item.system?.quantity ?? 1);
    if (quantity > 1) await item.update({ "system.quantity": quantity - 1 });
    else await item.delete();
    await announceStudy(result.data, action, actor, item, result.outcome);
    return result;
}

/** Documents a researcher can read: only what is in that character's own inventory (the party stash is not theirs to use) */
export function documentsFor(actorId) {
    const actor = game.actors.get(actorId);
    if (!actor) return [];
    const out = [];
    for (const item of actor.items) {
        const points = documentPoints(item);
        if (points) out.push({ actorId: actor.id, itemId: item.id, name: item.name, img: item.img, qty: item.system?.quantity ?? 1, points, owner: actor.name });
    }
    return out;
}

/* -------------------------------------------- */
/*  Researchers and rolling                     */
/* -------------------------------------------- */

export function researchers() {
    const members = game.actors?.party?.members?.filter((m) => m.type === "character") ?? [];
    const pool = members.length ? members : game.actors.filter((a) => a.type === "character" && a.hasPlayerOwner);
    return pool.filter((a) => game.user.isGM || a.isOwner).map((a) => ({ id: a.id, name: a.name, img: a.img }));
}

const slugify = (s) => String(s).trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Find the statistic for a skill name (slug, translated name or a Lore like "Academia Lore") */
export function statisticFor(actor, name) {
    const slug = slugify(name);
    if (slug === "perception") return actor.perception ?? null;
    const skills = actor?.skills ?? {};
    if (skills[slug]) return skills[slug];
    const lower = String(name).trim().toLowerCase();
    return Object.values(skills).find((s) => s?.slug === slug || String(s?.label ?? "").toLowerCase() === lower) ?? null;
}

/** Skill names offered while editing a check */
export function skillNames() {
    return SKILL_SLUGS.map((slug) => {
        const key = CONFIG.PF2E?.skills?.[slug]?.label;
        return slug === "perception" ? game.i18n.localize("PF2E.PerceptionLabel") : key ? game.i18n.localize(key) : slug[0].toUpperCase() + slug.slice(1);
    });
}

/** The skill (with modifier) a researcher would use for a check option, if they have it */
export function modFor(actorId, name) {
    const stat = statisticFor(game.actors.get(actorId), name);
    return stat ? (stat.check?.mod ?? stat.mod ?? 0) : null;
}

/** Roll and tell the GM. The DC stays secret unless the topic shows it. */
export async function rollResearch({ actorId, topicId, checkId, skill, dc }) {
    const actor = game.actors.get(actorId);
    const stat = statisticFor(actor, skill);
    if (!stat) {
        ui.notifications.warn(t("Errors.NoSkill", { skill }));
        return false;
    }
    const roll = await stat.roll({ dc: dc != null ? { value: dc } : undefined, extraRollOptions: ["pf2e-tweaks:research"] });
    if (!roll) return false;
    const natural = roll.dice?.[0]?.total;
    const degree = dc != null && Number.isInteger(roll.options?.degreeOfSuccess) ? roll.options.degreeOfSuccess : undefined;
    await send({ type: "result", topicId, checkId, actorId, skill, total: roll.total, natural, degree });
    return true;
}
