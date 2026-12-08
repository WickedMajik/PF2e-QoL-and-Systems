/**
 * Dig: everything that touches Foundry (settings, socket, rolls, compendium, party stash, chat).
 * The GM client keeps the session state in a world setting. Players send actions over the module socket and the
 * active GM applies them, so permissions never get in the way.
 */
import { MODULE_ID, t as rootT } from "../../config.js";
import { emptyState, reduce } from "./state.js";
import { buildPool, coinsToGold, goldToCoins, levelDC, resolveDig } from "./loot.js";
import { ARTIFACT_TIERS, DOCUMENT_TIERS, LOCATION_KEYS } from "./data.js";
import * as finds from "./finds.js";
import * as cacheGen from "./cache-gen.js";
import { rollTier } from "../resonator/data.js";
import * as resonatorCore from "../resonator/core.js";
import * as slot from "./slot-core.js";

export const SOCKET = `module.${MODULE_ID}`;
const EQUIPMENT_PACK = "pf2e.equipment-srd";
const POOL_FIELDS = ["system.level.value", "system.traits.rarity", "system.traits.value", "system.price"];

export const t = (key, data) => rootT(`Dig.${key}`, data);

/** Set by app.js so state changes can redraw the window */
export const hooks = { onStateChanged: () => {} };

/* -------------------------------------------- */
/*  Settings                                    */
/* -------------------------------------------- */

const NUMBER_SETTINGS = [
    ["digFocusBonus", 2, "FocusBonus"],
    ["digPityMax", 6, "PityMax"],
    ["digArtifactWeight", 60, "ArtifactWeight"],
    ["digDocumentWeight", 40, "DocumentWeight"],
    ["digComponentWeight", 15, "ComponentWeight"],
];

export function registerSettings() {
    finds.registerSettings();
    for (const [key, def, loc] of NUMBER_SETTINGS) {
        game.settings.register(MODULE_ID, key, {
            name: `PF2E_TWEAKS.Dig.Settings.${loc}.Name`,
            hint: `PF2E_TWEAKS.Dig.Settings.${loc}.Hint`,
            scope: "world", config: true, type: Number, default: def,
            onChange: key === "digPityMax" ? () => hooks.onStateChanged(getState()) : undefined,
        });
    }
    game.settings.register(MODULE_ID, "digTokens", {
        name: "PF2E_TWEAKS.Dig.Settings.Tokens.Name", hint: "PF2E_TWEAKS.Dig.Settings.Tokens.Hint",
        scope: "world", config: true, type: Boolean, default: true, onChange: () => hooks.onStateChanged(getState()),
    });
    game.settings.register(MODULE_ID, "digSound", {
        name: "PF2E_TWEAKS.Dig.Settings.Sound.Name", hint: "PF2E_TWEAKS.Dig.Settings.Sound.Hint",
        scope: "client", config: true, type: Boolean, default: false,
    });
    game.settings.register(MODULE_ID, "digDisabledMods", { scope: "world", config: false, type: Array, default: [] });
    game.settings.register(MODULE_ID, "digPity", { scope: "world", config: false, type: Number, default: 0, onChange: () => hooks.onStateChanged(getState()) });
    game.settings.register(MODULE_ID, "digState", {
        scope: "world", config: false, type: Object, default: emptyState(),
        onChange: (value) => hooks.onStateChanged(value),
    });
}

const setting = (key) => game.settings.get(MODULE_ID, key);

export function getState() {
    return { ...emptyState(), ...(game.settings.get(MODULE_ID, "digState") ?? {}) };
}

export const tokenMode = () => !!setting("digTokens");

export function getPity() {
    const max = Math.max(0, Math.round(setting("digPityMax")));
    return { value: Math.min(max, Math.max(0, Math.round(setting("digPity")))), max };
}

function lootConfig() {
    return { weights: { artifact: setting("digArtifactWeight"), document: setting("digDocumentWeight"), component: setting("digComponentWeight") } };
}

/* -------------------------------------------- */
/*  Party and actors                            */
/* -------------------------------------------- */

export function partyActor() {
    return game.actors?.party ?? null;
}

export function partyMembers() {
    const party = partyActor();
    const members = party?.members?.filter((m) => m.type === "character") ?? [];
    if (members.length) return members;
    return game.actors.filter((a) => a.type === "character" && a.hasPlayerOwner);
}

export function defaultLevel() {
    const members = partyMembers();
    if (!members.length) return 1;
    return Math.max(1, Math.round(members.reduce((s, m) => s + (m.level ?? 1), 0) / members.length));
}

export function skillOptions(actor) {
    return Object.values(actor?.skills ?? {})
        .filter((s) => s?.slug)
        .map((s) => ({ slug: s.slug, label: s.label ?? s.slug, mod: s.check?.mod ?? s.mod ?? 0, rank: Number.isInteger(s.rank) ? s.rank : 0 }))
        .sort((a, b) => b.rank - a.rank || a.label.localeCompare(b.label)); // best proficiency first
}

export function viewActors(state) {
    const out = {};
    for (const id of Object.keys(state.participants)) {
        const actor = game.actors.get(id);
        out[id] = { isOwner: !!actor?.isOwner, skills: skillOptions(actor) };
    }
    return out;
}

/* -------------------------------------------- */
/*  Sending and applying actions                */
/* -------------------------------------------- */

export function registerSocket() {
    game.socket.on(SOCKET, (message) => {
        if (message?.type !== "dig" || !game.user.isActiveGM) return;
        const user = game.users.get(message.userId);
        if (user) applyAction(message.action, user);
    });
}

/** Anyone can call this: the GM applies directly, others ask the active GM */
export async function send(action) {
    if (game.user.isActiveGM) return applyAction(action, game.user);
    if (!game.users.activeGM) {
        ui.notifications.warn(t("Errors.NoGM"));
        return;
    }
    game.socket.emit(SOCKET, { type: "dig", userId: game.user.id, action });
}

async function applyAction(action, user) {
    const state = getState();
    const ctx = {
        isGM: user.isGM,
        canControl: (actorId) => user.isGM || !!game.actors.get(actorId)?.testUserPermission(user, "OWNER"),
    };
    const result = reduce(state, action, ctx);
    if (result.error) {
        console.warn(`PF2e WickedMajik | Dig action ${action.type} refused: ${result.error}`);
        if (user.id === game.user.id) ui.notifications.warn(t(`Errors.${result.error}`));
        return;
    }
    await game.settings.set(MODULE_ID, "digState", result.state);
    if (action.type === "openCache") await buildCacheItem(state, result.state, action);
}

/** GM client: turn an opened cache into an item on the actor; put the cache back if that fails */
async function buildCacheItem(before, after, action) {
    const cache = after.results.caches[action.actorId].find((c) => c.id === action.cacheId);
    let done;
    try {
        const item = await cacheGen.deliver({ cache, level: after.level, digId: after.digId, actorId: action.actorId, choices: action.choices });
        done = { type: "cacheOpened", actorId: action.actorId, cacheId: action.cacheId, name: item.name, img: item.img, uuid: item.uuid };
    } catch (error) {
        console.error("PF2e WickedMajik | Cache could not be opened", error);
        ui.notifications.error(t("Errors.Cache"));
        done = { type: "cacheOpened", actorId: action.actorId, cacheId: action.cacheId, failed: true };
    }
    const result = reduce(getState(), done, { isGM: true, canControl: () => true });
    if (result.state) await game.settings.set(MODULE_ID, "digState", result.state);
}

/* -------------------------------------------- */
/*  GM operations                               */
/* -------------------------------------------- */

export async function startDig({ level, baseDc, location, mods }) {
    const members = partyMembers().map((m) => ({ id: m.id, name: m.name, img: m.img }));
    const pity = getPity();
    return send({
        type: "start", members, level, baseDc, focusBonus: setting("digFocusBonus"), tokens: tokenMode(),
        pityFull: pity.max > 0 && pity.value >= pity.max,
        location: { name: location, mods },
    });
}

let poolCache = null;

export async function getPool() {
    if (poolCache) return poolCache;
    const pack = game.packs.get(EQUIPMENT_PACK);
    if (!pack) {
        ui.notifications.warn(t("Errors.NoPack"));
        return [];
    }
    const index = await pack.getIndex({ fields: POOL_FIELDS });
    poolCache = buildPool(Array.from(index).map((e) => ({ ...e, uuid: e.uuid ?? `Compendium.${EQUIPMENT_PACK}.Item.${e._id}` })));
    return poolCache;
}

/** Draw the loot of the current dig and move to the review phase (also used to reroll) */
export async function resolve() {
    if (!game.user.isActiveGM) return;
    const state = getState();
    if (!["rolling", "review"].includes(state.phase)) return;
    const pool = [];
    const cfg = { ...lootConfig(), finds: await finds.loadFinds(), found: finds.getFound(), maxSpecial: setting("digMaxSpecial") };
    const results = resolveDig(state, cfg, pool);
    results.caches = {};
    const result = reduce(state, { type: "setResults", results }, { isGM: true, canControl: () => true });
    if (result.state) await game.settings.set(MODULE_ID, "digState", result.state);
}

/* -------------------------------------------- */
/*  Delivering the finds                        */
/* -------------------------------------------- */

const flagFor = (digId) => ({ [MODULE_ID]: { dig: { digId } } });

function artifactSource(item, digId) {
    const tier = ARTIFACT_TIERS.find((x) => x.key === item.tier);
    return {
        name: item.name, type: "treasure", img: item.img,
        system: {
            category: "art-object",
            quantity: item.qty ?? 1,
            price: { value: goldToCoins(item.gp) },
            description: { value: `<p>${t("Item.ArtifactDescription", { tier: t(`Tier.${item.tier}`) })}</p>` },
            traits: { rarity: tier && tier.cost >= 12 ? "rare" : tier && tier.cost >= 4 ? "uncommon" : "common", value: [] },
        },
        flags: flagFor(digId),
    };
}

function documentSource(item, digId) {
    return {
        name: item.name, type: "consumable", img: item.img,
        system: {
            category: "other",
            quantity: item.qty ?? 1,
            price: { value: goldToCoins(item.gp) },
            uses: { value: 1, max: 1 },
            description: { value: `<p>${t("Item.DocumentDescription", { tier: t(`Tier.${item.tier}`), points: item.points })}</p>` },
            traits: { rarity: "common", value: [] },
        },
        flags: { [MODULE_ID]: { dig: { digId }, document: { points: item.points, topic: null } } },
    };
}

async function equipmentSource(item, digId) {
    const doc = await fromUuid(item.uuid);
    if (!doc) return null;
    const source = doc.toObject();
    delete source._id;
    delete source.folder;
    delete source.sort;
    delete source.ownership;
    source.system.quantity = item.qty ?? 1;
    source.flags = { ...(source.flags ?? {}), [MODULE_ID]: { ...(source.flags?.[MODULE_ID] ?? {}), dig: { digId } } };
    return source;
}

/** Resonator components get a random tier: any tier up to what the party's level allows, higher tiers rarer */
function rankComponent(source, level) {
    const flag = source.flags?.[MODULE_ID]?.resonatorComponent;
    if (!flag) return source;
    flag.rank = rollTier(level ?? 1);
    return source;
}

/** An artifact, document or special find that comes from the pool (compendium or Dig Finds folder) */
async function poolSource(item, digId) {
    const source = await equipmentSource(item, digId);
    if (!source) return null;
    if (item.kind === "special") return rankComponent(source, getState().level);
    source.system.price = { value: goldToCoins(item.gp) }; // value comes from the dig budget
    if (item.kind === "document") {
        source.flags[MODULE_ID].document = { points: item.points, topic: source.flags[MODULE_ID].document?.topic ?? null };
        const note = `<p><em>${t("Item.DocumentDescription", { tier: t(`Tier.${item.tier}`), points: item.points })}</em></p>`;
        source.system.description = { ...(source.system.description ?? {}), value: `${source.system.description?.value ?? ""}${note}` };
    }
    return source;
}

async function sourceFor(item, digId) {
    if (item.kind === "equipment") return equipmentSource(item, digId);
    if (item.uuid) {
        const pooled = await poolSource(item, digId);
        if (pooled || item.kind === "special") return pooled;
    }
    return item.kind === "artifact" ? artifactSource(item, digId) : documentSource(item, digId);
}

async function chatCard(created, results, party, components = [], grants = []) {
    const rows = created.map((doc) => {
        const qty = doc.system.quantity > 1 ? ` ×${doc.system.quantity}` : "";
        return `<li>@UUID[${doc.uuid}]{${doc.name}}${qty}</li>`;
    });
    for (const c of components) rows.push(`<li><i class="fa-solid fa-microchip"></i> ${resonatorCore.componentName(c)} <em>${t("Chat.Component")}</em></li>`);
    for (const g of grants) rows.push(`<li><i class="fa-solid fa-skull"></i> ${t("Chat.Tokens", { name: foundry.utils.escapeHTML(g.name), n: g.tokens })}</li>`);
    const leftover = results.leftoverGp > 0 ? `<p>${t("Results.Leftover", { gp: results.leftoverGp })}</p>` : "";
    const content = `<div class="pf2e-tweaks-dig-card"><h3>${t("Chat.Title")}</h3><ul>${rows.join("")}</ul>${leftover}<p><em>${t("Chat.Stash", { party: party.name })}</em></p></div>`;
    const enriched = content;
    await ChatMessage.create({ content: enriched, speaker: { alias: t("Title") } });
}

/** GM: show the finds to the players (nothing is delivered or posted yet) */
export async function reveal() {
    if (!game.user.isActiveGM) return;
    await send({ type: "reveal" });
}

/** GM, after the players opened the cards: items go to the party stash, the fortune bar fills, the chat card is posted */
export async function accept() {
    if (!game.user.isActiveGM) return;
    const state = getState();
    if (state.phase !== "revealed" || !state.results || state.results.delivered) return;
    const party = partyActor();
    if (!party) {
        ui.notifications.warn(t("Errors.NoParty"));
        return;
    }
    const results = state.results;
    const sources = [];
    const components = [];
    const grants = {};
    for (const item of results.items) {
        if (item.kind === "token") { // tokens are not items: they go to the roller's slot machine wallet
            grants[item.owner] ??= { id: item.owner, name: item.ownerName, tokens: 0, finds: 0 };
            grants[item.owner].tokens += item.tokens;
            grants[item.owner].finds += 1;
            continue;
        }
        const source = await sourceFor(item, state.digId);
        const comp = source?.flags?.[MODULE_ID]?.resonatorComponent;
        if (comp) { // Resonator components are not items: they go to the party's component list
            for (let n = 0; n < (item.qty ?? 1); n++) components.push({ cid: comp.cid, rank: comp.rank });
            continue;
        }
        if (source) sources.push(source);
        else ui.notifications.warn(t("Errors.MissingItem", { name: item.name }));
    }
    let created = [];
    let addedComponents = [];
    try {
        created = sources.length ? await party.createEmbeddedDocuments("Item", sources) : [];
        addedComponents = components.length ? await resonatorCore.addToPool(components) : [];
        if (results.leftoverGp >= 0.01) await party.inventory.addCurrency(goldToCoins(results.leftoverGp));
        const tokens = Object.fromEntries(Object.values(grants).map((g) => [g.id, g.tokens]));
        if (Object.keys(tokens).length) await slot.grantTokens(tokens);
    } catch (error) {
        console.error("PF2e WickedMajik | Dig delivery failed", error);
        ui.notifications.error(t("Errors.Delivery"));
        return;
    }
    await chatCard(created, results, party, addedComponents, Object.values(grants));
    await finds.markFound(results.items.filter((i) => i.kind === "special" && i.once).map((i) => i.uuid));

    if (!state.tokens) {
        const pity = getPity();
        await game.settings.set(MODULE_ID, "digPity", Math.min(pity.max, pity.value + 1)); // the bar stays full once it is full
    }

    const result = reduce(state, { type: "accept", delivered: { count: created.length + addedComponents.length + Object.values(grants).reduce((s, g) => s + g.finds, 0), party: party.name } }, { isGM: true, canControl: () => true });
    if (result.state) await game.settings.set(MODULE_ID, "digState", result.state);
}

/** GM: set the fortune bar (current value and/or how many digs fill it) */
export async function setPity({ value, max }) {
    if (!game.user.isGM) return;
    if (Number.isFinite(max)) await game.settings.set(MODULE_ID, "digPityMax", Math.max(0, Math.round(max)));
    if (Number.isFinite(value)) await game.settings.set(MODULE_ID, "digPity", Math.max(0, Math.round(value)));
}

/** GM: empty the fortune bar */
export async function resetPity() {
    if (game.user.isGM) await game.settings.set(MODULE_ID, "digPity", 0);
}

export { levelDC, LOCATION_KEYS, DOCUMENT_TIERS, coinsToGold };

/* -------------------------------------------- */
/*  Rolling                                     */
/* -------------------------------------------- */

/** Roll a skill check for an actor against a DC. Returns {total, degree, label} or null if cancelled. */
export async function rollSkill(actorId, slug, dc) {
    const actor = game.actors.get(actorId);
    const statistic = actor?.skills?.[slug] ?? actor?.getStatistic?.(slug);
    if (!statistic) {
        ui.notifications.warn(t("Errors.NoSkill"));
        return null;
    }
    const roll = await statistic.roll({ dc, extraRollOptions: ["pf2e-tweaks:dig"] });
    if (!roll) return null;
    const degree = roll.options?.degreeOfSuccess;
    if (!Number.isInteger(degree)) {
        ui.notifications.warn(t("Errors.NoDegree"));
        return null;
    }
    return { total: roll.total, degree, label: statistic.label ?? slug, rank: Number.isInteger(statistic.rank) ? statistic.rank : 0 };
}
