/**
 * Battle Effects: everything that touches Foundry. The active GM client owns the state, posts the cards and applies
 * results; players only roll their own checks and report them over the module socket.
 */
import { MODULE_ID, t as rootT } from "../../config.js";
import { levelDC } from "../dig/loot.js";
import { PRESETS } from "./presets.js";
import { DEGREES, SAVES, avoidLimit, degree, entryLabel, fires, isExpired, normalize, passiveRules, randomSubset, resolveFormula, shiftDegree, targetsOf } from "./rules.js";

export const t = (key, data) => rootT(`Battle.${key}`, data);
export const S = { enabled: "battleEnabled", state: "battleState", library: "battleLibrary" };
const SOCKET = `module.${MODULE_ID}`;
const ITEM_FLAG = "battleKey";
export const hooks = { onChanged: () => {} };

export const enabled = () => game.settings.get(MODULE_ID, S.enabled);
/** Stored effects are normalized so ones started with an older version keep working */
export function getState() {
    const state = { active: [], seen: {}, ...foundry.utils.deepClone(game.settings.get(MODULE_ID, S.state) ?? {}) };
    for (const a of state.active) a.def = normalize(a.def);
    return state;
}
const setState = (state) => game.settings.set(MODULE_ID, S.state, state);

/** Everything that changes shared data runs one after another on the GM client */
let queue = Promise.resolve();
const serial = (fn) => (queue = queue.then(fn).catch((error) => console.error("PF2e WickedMajik | Battle effects", error)));

/* -------------------------------------------- */
/*  Library                                      */
/* -------------------------------------------- */

export function library() {
    const custom = (game.settings.get(MODULE_ID, S.library) ?? []).map(normalize);
    return [...custom, ...PRESETS.map((p) => ({ ...p, preset: true }))];
}

export async function saveEffect(def) {
    const list = foundry.utils.deepClone(game.settings.get(MODULE_ID, S.library) ?? []);
    const clean = normalize({ ...def, id: def.id || foundry.utils.randomID() });
    const i = list.findIndex((d) => d.id === clean.id);
    if (i >= 0) list[i] = clean;
    else list.push(clean);
    await game.settings.set(MODULE_ID, S.library, list);
    return clean;
}

export async function deleteEffect(id) {
    await game.settings.set(MODULE_ID, S.library, (game.settings.get(MODULE_ID, S.library) ?? []).filter((d) => d.id !== id));
}

/* -------------------------------------------- */
/*  Numbers and creatures                        */
/* -------------------------------------------- */

export function partyLevel() {
    const levels = (game.actors.party?.members ?? []).filter((a) => a.type === "character").map((a) => a.level);
    return levels.length ? Math.max(...levels) : 1;
}
const checkDC = (type, dc) => (type === "none" ? 0 : dc || (type === "flat" ? 11 : levelDC(partyLevel())));
export const dcOf = (def) => checkDC(def.check.type, def.check.dc);
export const formulaOf = (def) => (def.damage ? resolveFormula(def.damage, partyLevel()) : "");

const info = (token, actor, extra) => ({
    token, actor, uuid: actor.uuid, name: token?.name ?? actor.name, alliance: actor.alliance,
    traits: [...(actor.traits ?? actor.system?.traits?.value ?? [])], airborne: (token?.elevation ?? 0) > 0, ...extra,
});
const fromCombatant = (c) => (c.actor && c.actor.type !== "hazard" && c.token ? info(c.token, c.actor, { id: c.id, defeated: c.isDefeated, hidden: c.hidden || c.token.hidden }) : null);
export const combatants = (combat = game.combat) => (combat?.combatants.contents ?? []).map(fromCombatant).filter(Boolean);

/** Creatures for "trigger now": the encounter, or without one the selected tokens */
function manualPool() {
    if (game.combat?.combatants.size) return combatants();
    return (canvas.tokens?.controlled ?? []).filter((tk) => tk.actor).map((tk) => info(tk.document, tk.actor, { id: tk.document.id, hidden: tk.document.hidden }));
}

/** Conditions get the compendium link of the system condition, so they can be opened and dragged */
export function withLinks(def) {
    const copy = foundry.utils.deepClone(def);
    for (const list of [copy.grants, ...Object.values(copy.outcomes).map((o) => o.conditions)]) {
        for (const e of list) {
            if (e.kind !== "condition" || e.uuid) continue;
            const item = game.pf2e?.ConditionManager?.getCondition(e.slug);
            if (item) Object.assign(e, { uuid: item.sourceId ?? item.uuid, name: item.name.replace(/\s+\d+$/, ""), img: item.img });
        }
    }
    return copy;
}

/** Active effects with the numbers shown in lists */
export function activeList() {
    const round = game.combat?.round ?? 0;
    return getState().active.map((a) => ({
        key: a.key,
        def: withLinks(a.def),
        rounds: a.def.duration ? (a.start && round ? Math.max(0, a.start + a.def.duration - round) : a.def.duration) : 0,
        dc: dcOf(a.def),
        formula: formulaOf(a.def),
        used: Object.keys(a.used ?? {}).length > 0,
        immune: Object.keys(a.immune ?? {}).length,
    }));
}

/* -------------------------------------------- */
/*  Activating and ending (GM)                   */
/* -------------------------------------------- */

async function chooseTargets(def) {
    const pool = combatants();
    if (!pool.length) { ui.notifications.warn(t("NeedEncounter")); return null; }
    const boxes = pool.map((c) => `<label style="display:block"><input type="checkbox" name="c" value="${c.id}"> ${foundry.utils.escapeHTML(c.name)}</label>`).join("");
    return foundry.applications.api.DialogV2.prompt({
        window: { title: def.name }, content: `<p>${t("ChooseTargets")}</p>${boxes}`,
        ok: { label: t("Activate"), callback: (event, button) => [...button.form.querySelectorAll("input[name=c]:checked")].map((el) => el.value) },
        rejectClose: false,
    });
}

export async function activate(id) {
    if (!game.user.isActiveGM) return ui.notifications.warn(t("ActiveGMOnly"));
    const def = library().find((d) => d.id === id);
    if (!def) return;
    let chosen = null;
    if (def.target === "choose") {
        chosen = await chooseTargets(def);
        if (!chosen?.length) return;
    }
    const { preset, ...clean } = def;
    await serial(async () => {
        const state = getState();
        state.active.push({ key: foundry.utils.randomID(), def: clean, chosen, start: game.combat?.started ? game.combat.round : 0, used: {}, immune: {} });
        await setState(state);
        await syncPassive();
        await announce(clean, "Starts");
    });
}

export function end(key) {
    return serial(async () => {
        const state = getState();
        const ended = state.active.filter((a) => !key || a.key === key);
        if (!ended.length) return;
        state.active = state.active.filter((a) => !ended.includes(a));
        await setState(state);
        await syncPassive();
        for (const a of ended) await announce(a.def, "Ends");
    });
}

export function refill(key) {
    return serial(async () => {
        const state = getState();
        const active = state.active.find((a) => a.key === key);
        if (!active) return;
        active.used = {};
        active.immune = {};
        await setState(state);
    });
}

async function announce(def, key) {
    if (def.visibility === "hidden") return;
    const esc = foundry.utils.escapeHTML;
    await ChatMessage.create({ content: `<p><strong>${esc(t(key, { name: def.name }))}</strong></p>${key === "Starts" && def.description ? `<p>${esc(def.description)}</p>` : ""}`, speaker: { alias: t("Title") } });
}

/** End effects whose duration is over */
async function prune(round) {
    const state = getState();
    const over = state.active.filter((a) => isExpired(a, round));
    if (!over.length) return;
    state.active = state.active.filter((a) => !over.includes(a));
    await setState(state);
    await syncPassive();
    for (const a of over) await announce(a.def, "Ends");
}

/* -------------------------------------------- */
/*  Triggers (active GM)                         */
/* -------------------------------------------- */

const DamageRollClass = () => CONFIG.Dice.rolls.find((r) => r.name === "DamageRoll");

async function rollDamage(def) {
    const formula = formulaOf(def);
    if (!formula) return { formula: "", total: null, roll: null };
    const roll = def.damageType === "healing" ? new Roll(formula) : new (DamageRollClass())(`(${formula})[${def.damageType}]`);
    await roll.evaluate();
    return { formula, total: roll.total, roll: roll.toJSON() };
}

const conOf = (actor) => actor.abilities?.con?.mod ?? 0;

async function postCard(active, targets) {
    if (!targets.length) return;
    const { def } = active;
    const auto = def.check.type === "none";
    const rows = targets.map((c) => ({
        id: foundry.utils.randomID(),
        tokenUuid: c.token.uuid,
        name: c.name,
        img: c.token.texture?.src ?? c.actor.img,
        npc: !c.actor.hasPlayerOwner,
        secret: !!c.hidden,
        status: auto ? "rolled" : "pending",
        tried: [],
        degree: auto ? "failure" : null,
        roll: null,
        lefts: def.avoids.map((a, i) => (a.rounds ? Math.max(0, avoidLimit(a, conOf(c.actor)) - (active.used?.[`${c.actor.uuid}|${i}`] ?? 0)) : null)),
        result: "",
    }));
    const card = { key: active.key, def: withLinks(def), dc: dcOf(def), avoidDcs: def.avoids.map((a) => checkDC(a.check, a.dc)), rows, ...(await rollDamage(def)) };
    await ChatMessage.create({
        content: `<p>${foundry.utils.escapeHTML(def.name)}</p>`,
        speaker: { alias: t("Title") },
        whisper: def.visibility === "hidden" ? ChatMessage.getWhisperRecipients("GM").map((u) => u.id) : [],
        flags: { [MODULE_ID]: { battle: card } },
    });
}

async function runEvent(event, combat, only = null) {
    const state = getState();
    for (const active of state.active) {
        if (!fires(active, event)) continue;
        let targets = targetsOf(active, only ? [only] : combatants(combat));
        if (event.type === "roundStart" || event.type === "roundEnd") targets = randomSubset(targets, active.def.random);
        await postCard(active, targets);
    }
}

export function triggerNow(key) {
    return serial(async () => {
        const active = getState().active.find((a) => a.key === key);
        if (!active) return;
        const pool = manualPool();
        const targets = randomSubset(targetsOf(active, pool), active.def.random);
        if (!targets.length) return ui.notifications.warn(t("NoTargets"));
        await postCard(active, targets);
    });
}

/** GM picks who the effect happens to this time; filters and "affects" are ignored on purpose */
export async function triggerOn(key) {
    const active = getState().active.find((a) => a.key === key);
    if (!active) return;
    const pool = game.combat?.combatants.size ? combatants() : (canvas.scene?.tokens.contents ?? []).filter((tk) => tk.actor && tk.actor.type !== "hazard").map((tk) => info(tk, tk.actor, { id: tk.id, hidden: tk.hidden }));
    if (!pool.length) return ui.notifications.warn(t("NoTargets"));
    const marked = new Set([...(game.user.targets ?? []), ...(canvas.tokens?.controlled ?? [])].map((tk) => tk.document.uuid));
    const esc = foundry.utils.escapeHTML;
    const boxes = pool.map((c) => `<label class="wm-be-choose"><input type="checkbox" name="c" value="${c.id}"${marked.has(c.token.uuid) ? " checked" : ""}> <img src="${esc(c.token.texture?.src ?? c.actor.img)}" width="24" height="24"> ${esc(c.name)}</label>`).join("");
    const ids = await foundry.applications.api.DialogV2.prompt({
        window: { title: active.def.name }, content: `<p>${t("ChooseNow")}</p>${boxes}`,
        ok: { label: t("TriggerNow"), callback: (event, button) => [...button.form.querySelectorAll("input[name=c]:checked")].map((el) => el.value) },
        rejectClose: false,
    });
    if (!ids?.length) return;
    await serial(() => postCard(active, pool.filter((c) => ids.includes(c.id))));
}

/** A spell was cast or an attack rolled by a creature in the encounter */
function onAction(message) {
    const combat = game.combat;
    const flags = message.flags?.pf2e;
    if (!combat?.started || !flags) return;
    const context = flags.context;
    let type = null;
    if (["attack-roll", "spell-attack-roll"].includes(context?.type)) type = context.isReroll ? null : "attack";
    else if (flags.origin?.type === "spell" && !message.isRoll && flags.origin.rollOptions?.includes("origin:action:slug:cast-a-spell")) type = "spellCast";
    if (!type) return;
    const { token, actor } = message.speaker ?? {};
    const combatant = combat.combatants.contents.find((c) => (token ? c.tokenId === token : c.actorId === actor));
    const who = combatant && fromCombatant(combatant);
    if (!who) return;
    const traits = [...(message.item?.system?.traits?.value ?? [])];
    return serial(() => runEvent({ type, round: combat.round, traits }, combat, who));
}

function onRound(combat, round) {
    return serial(async () => {
        const state = getState();
        if (!state.active.length || (state.seen[combat.id] ?? 0) >= round) return; // never twice for one round
        state.seen[combat.id] = round;
        // the previous round is over before the new one begins
        if (round > 1) await runEvent({ type: "roundEnd", round: round - 1 }, combat);
        for (const active of state.active) active.start ||= round;
        await setState(state);
        await runEvent({ type: "roundStart", round }, combat);
    });
}

function onTurn(type, combatant, combat) {
    const who = fromCombatant(combatant);
    if (!who || who.defeated) return;
    const round = (type === "turnEnd" ? combatant.roundOfLastTurnEnd : null) ?? combat.round;
    return serial(async () => {
        if (type === "turnStart") await prune(round);
        await runEvent({ type, round }, combat, who);
    });
}

export function registerTriggers() {
    Hooks.on("updateCombat", (combat, changes) => {
        if (game.user.isActiveGM && combat.started && "round" in changes) onRound(combat, changes.round);
    });
    Hooks.on("pf2e.startTurn", (combatant, combat) => { if (game.user.isActiveGM) onTurn("turnStart", combatant, combat); });
    Hooks.on("pf2e.endTurn", (combatant, combat) => { if (game.user.isActiveGM) onTurn("turnEnd", combatant, combat); });
    Hooks.on("createChatMessage", (message) => { if (game.user.isActiveGM) onAction(message); });
    for (const hook of ["createCombatant", "deleteCombatant"]) Hooks.on(hook, () => { if (game.user.isActiveGM) serial(syncPassive); });
    Hooks.on("deleteCombat", (combat) => {
        if (!game.user.isActiveGM || !combat.started) return;
        // effects belong to the encounter: when it is over they are gone
        end(null).then(() => serial(async () => {
            const state = getState();
            delete state.seen[combat.id];
            await setState(state);
        }));
    });
}

/* -------------------------------------------- */
/*  Passive effects: an effect item per creature */
/* -------------------------------------------- */

export async function syncPassive() {
    if (!game.user.isActiveGM) return;
    const passive = getState().active.filter((a) => a.def.kind === "passive");
    const wanted = new Map(); // actor -> Map(key, def)
    const pool = combatants();
    for (const a of passive) {
        for (const c of targetsOf(a, pool.map((p) => ({ ...p, defeated: false, airborne: false })))) {
            if (!wanted.has(c.actor)) wanted.set(c.actor, new Map());
            wanted.get(c.actor).set(a.key, a.def);
        }
    }
    // every actor that could still carry an old effect
    const all = new Set([...game.actors, ...wanted.keys()]);
    for (const scene of game.scenes) for (const token of scene.tokens) if (!token.actorLink && token.actor) all.add(token.actor);
    for (const actor of all) {
        const mine = wanted.get(actor) ?? new Map();
        const has = actor.items.filter((i) => i.flags?.[MODULE_ID]?.[ITEM_FLAG]);
        const stale = has.filter((i) => !mine.has(i.flags[MODULE_ID][ITEM_FLAG])).map((i) => i.id);
        if (stale.length) await actor.deleteEmbeddedDocuments("Item", stale);
        const present = new Set(has.map((i) => i.flags[MODULE_ID][ITEM_FLAG]));
        for (const [key, def] of mine) {
            if (present.has(key)) continue;
            try {
                const items = [effectData(key, def)];
                for (const entry of def.grants) {
                    // conditions stay after the effect ends, like any applied condition; effects are removed with it
                    if (entry.kind === "condition") await addCondition(actor, entry);
                    else items.push(await grantData(key, entry));
                }
                await actor.createEmbeddedDocuments("Item", items.filter(Boolean));
            } catch (error) {
                console.error("PF2e WickedMajik | Battle effects", error);
                ui.notifications.warn(t("BadRules", { name: def.name }));
            }
        }
    }
}

const effectData = (key, def) => ({
    type: "effect",
    name: t("EffectName", { name: def.visibility === "hidden" ? "?" : def.name }),
    img: def.img,
    system: {
        description: { value: `<p>${foundry.utils.escapeHTML(def.description)}</p>` },
        // modifier labels show on players' rolls, so a hidden effect must not use its real name there
        rules: passiveRules(def.visibility === "hidden" ? { ...def, name: t("Title") } : def),
        duration: { value: -1, unit: "unlimited", sustained: false, expiry: null },
        tokenIcon: { show: true },
        unidentified: def.visibility === "hidden",
        level: { value: 1 },
    },
    flags: { [MODULE_ID]: { [ITEM_FLAG]: key } },
});

/** A copy of a dropped effect item, tagged with the battle effect it belongs to (if any) */
async function grantData(key, entry) {
    const item = await fromUuid(entry.uuid);
    if (!item) { ui.notifications.warn(t("Missing", { name: entry.name })); return null; }
    const data = item.toObject();
    delete data._id;
    if (key) foundry.utils.mergeObject(data, { flags: { [MODULE_ID]: { [ITEM_FLAG]: key } } });
    return data;
}

async function addCondition(actor, { slug, value }) {
    const has = actor.itemTypes.condition.find((c) => c.slug === slug && !c.isLocked);
    if (!value) {
        if (!has) await actor.increaseCondition(slug);
    } else if (!has || has.value < value) await actor.increaseCondition(slug, { value: has ? value - has.value : value });
}

/* -------------------------------------------- */
/*  Card actions                                 */
/* -------------------------------------------- */

export function cardOf(message) {
    const card = message?.flags?.[MODULE_ID]?.battle;
    return card ? { ...card, def: normalize(card.def), avoidDcs: card.avoidDcs ?? [] } : null;
}
const actorOf = (row) => fromUuidSync(row.tokenUuid)?.actor ?? null;
export const ownsRow = (row, user = game.user) => !!actorOf(row)?.testUserPermission(user, "OWNER");
const heroPoints = (actor) => (actor?.type === "character" ? actor.system?.resources?.heroPoints?.value ?? 0 : 0);
export const canHero = (row) => !row.hero && ownsRow(row) && heroPoints(actorOf(row)) > 0;

/**
 * Roll a check on this client without a chat message of its own: the result is written into the card.
 * Returns {degree, roll, die} or null when the roll was cancelled.
 */
async function rollCheck(card, row, type, dc, { event, skipDialog } = {}) {
    const actor = actorOf(row);
    if (!actor) return null;
    const hidden = card.def.visibility === "hidden" || row.npc;
    let roll;
    let result;
    if (type === "flat") {
        roll = await new Roll("1d20").evaluate();
        result = degree(roll.total, roll.total, dc);
    } else {
        const statistic = SAVES.includes(type) ? actor.saves?.[type] : type === "perception" ? actor.perception : actor.skills?.[type];
        if (!statistic?.roll) { ui.notifications.warn(t("NoSave", { name: row.name })); return null; }
        roll = await statistic.roll({
            event, createMessage: false, ...(skipDialog ? { skipDialog: true } : {}),
            dc: { value: dc, visible: card.def.visibility === "full" },
            extraRollOptions: card.def.damage && card.def.damageType !== "healing" ? ["damaging-effect"] : [],
        });
        const d = roll?.options?.degreeOfSuccess ?? roll?.degreeOfSuccess;
        if (!Number.isInteger(d)) return null;
        result = DEGREES[3 - d];
    }
    // 3d dice (if installed) and the dice sound, since there is no roll message to play them
    if (game.dice3d) await game.dice3d.showForRoll(roll, game.user, !hidden);
    else if (CONFIG.sounds?.dice) foundry.audio?.AudioHelper?.play({ src: CONFIG.sounds.dice }, false);
    return { degree: result, roll: roll.total, die: roll.dice?.[0]?.total ?? 0 };
}

const pending = new Set();
export async function cardAction(message, action, rowId, event, option) {
    const card = cardOf(message);
    if (!card) return;
    if (action === "rollNpcs") {
        for (const row of card.rows) if (row.npc && row.status === "pending") await cardAction(message, "roll", row.id, { skipDialog: true });
        return;
    }
    if (action === "applyAll") return serial(async () => { for (const row of card.rows) await applyRow(message, row.id); });
    const row = card.rows.find((r) => r.id === rowId);
    const lock = `${message.id}.${rowId}`;
    if (!row || pending.has(lock)) return;
    pending.add(lock);
    const base = { messageId: message.id, rowId };
    const opts = event?.skipDialog ? { skipDialog: true } : { event };
    try {
        if (action === "roll" || action === "hero") {
            if (action === "hero" && !canHero(row)) return;
            const result = await rollCheck(card, row, card.def.check.type, card.dc, opts);
            if (result) await send({ action: action === "hero" ? "hero" : "result", ...base, ...result });
        } else if (action === "avoid") {
            const way = card.def.avoids[option];
            if (!way) return;
            let result = null;
            if (way.check !== "none") {
                result = await rollCheck(card, row, way.check, card.avoidDcs[option], opts);
                if (!result) return;
            }
            await send({ action, ...base, option, ...result });
        } else if (["reset", "up", "down"].includes(action)) await send({ action, ...base });
        else if (action === "apply") await serial(() => applyRow(message, rowId));
    } finally {
        pending.delete(lock);
    }
}

async function send(request) {
    if (game.user.isActiveGM) return serial(() => handle(request, game.user));
    if (!game.users.activeGM) return ui.notifications.warn(t("NoGM"));
    game.socket.emit(SOCKET, { type: "battle", userId: game.user.id, request });
}

export function registerSocket() {
    game.socket.on(SOCKET, (msg) => {
        if (msg?.type !== "battle" || !game.user.isActiveGM) return;
        const user = game.users.get(msg.userId);
        if (user) serial(() => handle(msg.request, user));
    });
}

const writeRows = (message, card) => message.update({ [`flags.${MODULE_ID}.battle.rows`]: card.rows });

async function handle(request, user) {
    const message = game.messages.get(request?.messageId);
    const card = foundry.utils.deepClone(cardOf(message));
    const row = card?.rows.find((r) => r.id === request.rowId);
    if (!row || !(user.isGM || ownsRow(row, user))) return;
    const actor = actorOf(row);
    if (!actor) return;
    const state = getState();
    const active = state.active.find((a) => a.key === card.key);
    const auto = card.def.check.type === "none";
    const rolled = () => Object.assign(row, { degree: request.degree, roll: Number(request.roll) || 0, die: Number(request.die) || 0 });
    const valid = DEGREES.includes(request.degree);

    if (request.action === "result") {
        if (row.status !== "pending" || !valid) return;
        rolled();
        row.status = "rolled";
    } else if (request.action === "hero") {
        const points = heroPoints(actor);
        if (row.status !== "rolled" || row.hero || !valid || points < 1) return;
        await actor.update({ "system.resources.heroPoints.value": points - 1 });
        rolled();
        row.hero = true;
    } else if (request.action === "up" || request.action === "down") {
        if (!user.isGM || row.status !== "rolled" || auto) return;
        row.degree = shiftDegree(row.degree, request.action === "up" ? 1 : -1);
    } else if (request.action === "avoid") {
        const i = Number(request.option);
        const way = card.def.avoids[i];
        if (!way || !(row.status === "pending" || (row.status === "rolled" && auto)) || row.tried?.includes(i)) return;
        if (way.check !== "none" && !valid) return;
        const useKey = `${actor.uuid}|${i}`;
        if (way.rounds) {
            const used = active?.used?.[useKey] ?? 0;
            const left = avoidLimit(way, conOf(actor)) - used;
            if (left <= 0) return;
            row.lefts[i] = left - 1;
            if (active) active.used = { ...active.used, [useKey]: used + 1 };
        }
        const success = way.check === "none" || request.degree === "success" || request.degree === "criticalSuccess";
        if (success) {
            Object.assign(row, { status: "avoided", avoidedBy: way.label, option: i, roll: way.check === "none" ? null : Number(request.roll) || 0, immune: way.result === "immune" });
            if (row.immune && active) active.immune = { ...active.immune, [actor.uuid]: true };
        } else {
            row.tried = [...(row.tried ?? []), i];
            ui.notifications.info(t("Failed", { name: row.name, label: way.label, total: Number(request.roll) || 0 }));
        }
        if (active) await setState(state);
    } else if (request.action === "reset" && user.isGM) {
        if (row.status === "avoided" && active) {
            const useKey = `${actor.uuid}|${row.option}`;
            if (row.lefts?.[row.option] != null) row.lefts[row.option] += 1;
            if (active.used?.[useKey]) active.used[useKey] -= 1;
            if (row.immune) delete active.immune?.[actor.uuid];
            await setState(state);
        }
        Object.assign(row, { status: auto ? "rolled" : "pending", degree: auto ? "failure" : null, roll: null, die: 0, result: "", tried: [], immune: false });
    } else return;
    await writeRows(message, card);
}

/** GM: damage or healing and conditions for one creature, according to its degree of success */
async function applyRow(message, rowId) {
    if (!game.user.isGM) return;
    const card = foundry.utils.deepClone(cardOf(message));
    const row = card?.rows.find((r) => r.id === rowId);
    if (!row || row.status !== "rolled") return;
    const token = fromUuidSync(row.tokenUuid);
    const actor = token?.actor;
    if (!actor) return;
    const { def } = card;
    const outcome = def.outcomes[row.degree] ?? def.outcomes.failure;
    const mult = def.check.type === "none" ? 1 : outcome.mult;
    const parts = [];

    if (card.roll && mult > 0) {
        if (def.damageType === "healing") {
            const amount = Math.floor(card.total * mult);
            await actor.applyDamage({ damage: -amount, token });
            parts.push(t("Healed", { n: amount }));
        } else {
            const Damage = DamageRollClass();
            let damage = Damage.fromData(card.roll);
            if (mult !== 1) damage = damage.alter(mult, 0);
            await actor.applyDamage({ damage, token, rollOptions: new Set(["damaging-effect"]) });
            parts.push(`${damage.total} ${t(`Damage.${def.damageType}`)}`);
        }
    }
    if (outcome.persistent && def.damageType !== "healing") {
        const damage = new (DamageRollClass())(`${/[+-]/.test(outcome.persistent) ? `(${outcome.persistent})` : outcome.persistent}[persistent,${def.damageType}]`);
        await damage.evaluate();
        await actor.applyDamage({ damage, token });
        parts.push(`${outcome.persistent} ${t("Persistent")}`);
    }
    for (const entry of outcome.conditions) {
        if (entry.kind === "condition") await addCondition(actor, entry);
        else {
            const data = await grantData(null, entry);
            if (!data) continue;
            await actor.createEmbeddedDocuments("Item", [data]);
        }
        parts.push(entryLabel(entry));
    }
    Object.assign(row, { status: "applied", result: parts.join(", ") || t("NoEffect") });
    await writeRows(message, card);
}
