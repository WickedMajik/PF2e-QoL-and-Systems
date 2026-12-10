/**
 * Battle Effects: everything that touches Foundry. The active GM client owns the state, posts the cards and applies
 * results; players only roll their own checks and report them over the module socket.
 */
import { MODULE_ID, t as rootT } from "../../config.js";
import { levelDC } from "../dig/loot.js";
import { PRESETS } from "./presets.js";
import { avoidLimit, degree, fires, isExpired, normalize, passiveRules, randomSubset, resolveFormula, targetsOf } from "./rules.js";

export const t = (key, data) => rootT(`Battle.${key}`, data);
export const S = { enabled: "battleEnabled", state: "battleState", library: "battleLibrary" };
const SOCKET = `module.${MODULE_ID}`;
const ITEM_FLAG = "battleKey";
export const hooks = { onChanged: () => {} };

export const enabled = () => game.settings.get(MODULE_ID, S.enabled);
export const getState = () => ({ active: [], seen: {}, ...foundry.utils.deepClone(game.settings.get(MODULE_ID, S.state) ?? {}) });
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
export const dcOf = (def) => (def.check.type === "none" ? 0 : def.check.dc || (def.check.type === "flat" ? 11 : levelDC(partyLevel())));
export const formulaOf = (def) => (def.damage ? resolveFormula(def.damage, partyLevel()) : "");

const info = (token, actor, extra) => ({
    token, actor, name: token?.name ?? actor.name, alliance: actor.alliance, ...extra,
});
const fromCombatant = (c) => (c.actor && c.actor.type !== "hazard" && c.token ? info(c.token, c.actor, { id: c.id, defeated: c.isDefeated, hidden: c.hidden || c.token.hidden }) : null);
export const combatants = (combat = game.combat) => (combat?.combatants.contents ?? []).map(fromCombatant).filter(Boolean);

/** Creatures for "trigger now": the encounter, or without one the selected tokens */
function manualPool() {
    if (game.combat?.combatants.size) return combatants();
    return (canvas.tokens?.controlled ?? []).filter((tk) => tk.actor).map((tk) => info(tk.document, tk.actor, { id: tk.document.id, hidden: tk.document.hidden }));
}

/** Active effects with the numbers shown in lists */
export function activeList() {
    const round = game.combat?.round ?? 0;
    return getState().active.map((a) => ({
        key: a.key,
        def: a.def,
        rounds: a.def.duration ? (a.start && round ? Math.max(0, a.start + a.def.duration - round) : a.def.duration) : 0,
        dc: dcOf(a.def),
        formula: formulaOf(a.def),
        breathUsed: Object.keys(a.breath ?? {}).length > 0,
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
        state.active.push({ key: foundry.utils.randomID(), def: clean, chosen, start: game.combat?.started ? game.combat.round : 0, breath: {} });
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
        active.breath = {};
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
        degree: auto ? "failure" : null,
        roll: null,
        left: def.avoid.label && def.avoid.rounds ? Math.max(0, avoidLimit(def, c.actor.abilities?.con?.mod ?? 0) - (active.breath?.[c.actor.uuid] ?? 0)) : null,
        result: "",
    }));
    const card = { key: active.key, def, dc: dcOf(def), rows, ...(await rollDamage(def)) };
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
        if (event.type === "roundStart") targets = randomSubset(targets, active.def.random);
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

function onRound(combat, round) {
    return serial(async () => {
        const state = getState();
        if (!state.active.length || (state.seen[combat.id] ?? 0) >= round) return; // never twice for one round
        state.seen[combat.id] = round;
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
        for (const c of targetsOf(a, pool.map((p) => ({ ...p, defeated: false })))) {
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
                await actor.createEmbeddedDocuments("Item", [effectData(key, def)]);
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

/* -------------------------------------------- */
/*  Card actions                                 */
/* -------------------------------------------- */

export const cardOf = (message) => message?.flags?.[MODULE_ID]?.battle ?? null;
const actorOf = (row) => fromUuidSync(row.tokenUuid)?.actor ?? null;
export const ownsRow = (row, user = game.user) => !!actorOf(row)?.testUserPermission(user, "OWNER");

/** Roll the check on this client; returns {degree, roll} or null when the roll was cancelled */
async function rollCheck(card, row, event) {
    const actor = actorOf(row);
    const type = card.def.check.type;
    if (!actor) return null;
    if (type === "flat") {
        const roll = await new Roll("1d20").evaluate();
        await roll.toMessage({ speaker: ChatMessage.getSpeaker({ actor }), flavor: `${t("Check.flat")}: ${foundry.utils.escapeHTML(card.def.name)}` }, row.npc || card.def.visibility === "hidden" ? { rollMode: "gmroll" } : {});
        return { degree: degree(roll.total, roll.total, card.dc), roll: roll.total };
    }
    const statistic = actor.saves?.[type];
    if (!statistic) { ui.notifications.warn(t("NoSave", { name: row.name })); return null; }
    const result = await statistic.roll({
        event, dc: { value: card.dc, visible: card.def.visibility === "full" },
        ...(card.def.visibility === "hidden" ? { rollMode: "gmroll" } : {}),
        extraRollOptions: card.def.damage && card.def.damageType !== "healing" ? ["damaging-effect"] : [],
    });
    const d = result?.options?.degreeOfSuccess ?? result?.degreeOfSuccess;
    return Number.isInteger(d) ? { degree: ["criticalFailure", "failure", "success", "criticalSuccess"][d], roll: result.total } : null;
}

const pending = new Set();
export async function cardAction(message, action, rowId, event) {
    const card = cardOf(message);
    if (!card) return;
    if (action === "rollNpcs") {
        for (const row of card.rows) if (row.npc && row.status === "pending") await cardAction(message, "roll", row.id, event);
        return;
    }
    if (action === "applyAll") return serial(async () => { for (const row of card.rows) await applyRow(message, row.id); });
    const row = card.rows.find((r) => r.id === rowId);
    const lock = `${message.id}.${rowId}`;
    if (!row || pending.has(lock)) return;
    pending.add(lock);
    try {
        if (action === "roll") {
            const result = await rollCheck(card, row, event);
            if (result) await send({ action: "result", messageId: message.id, rowId, ...result });
        } else if (action === "avoid" || action === "reset") await send({ action, messageId: message.id, rowId });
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

    if (request.action === "result") {
        if (row.status !== "pending") return;
        if (!["criticalFailure", "failure", "success", "criticalSuccess"].includes(request.degree)) return;
        Object.assign(row, { status: "rolled", degree: request.degree, roll: Number(request.roll) || 0 });
    } else if (request.action === "avoid") {
        if (!card.def.avoid.label || !(row.status === "pending" || (row.status === "rolled" && auto))) return;
        if (row.left !== null) {
            const used = active?.breath?.[actor.uuid] ?? 0;
            const left = avoidLimit(card.def, actor.abilities?.con?.mod ?? 0) - used;
            if (left <= 0) return;
            row.left = left - 1;
            if (active) {
                active.breath = { ...active.breath, [actor.uuid]: used + 1 };
                await setState(state);
            }
        }
        row.status = "avoided";
    } else if (request.action === "reset" && user.isGM) {
        if (row.status === "avoided" && row.left !== null) {
            row.left += 1;
            if (active?.breath?.[actor.uuid]) {
                active.breath[actor.uuid] -= 1;
                await setState(state);
            }
        }
        Object.assign(row, { status: auto ? "rolled" : "pending", degree: auto ? "failure" : null, roll: null, result: "" });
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
    for (const { slug, value } of outcome.conditions) {
        const has = actor.itemTypes.condition.find((c) => c.slug === slug && !c.isLocked);
        if (!value) {
            if (!has) await actor.increaseCondition(slug);
        } else if (!has || has.value < value) await actor.increaseCondition(slug, { value: has ? value - has.value : value });
        parts.push(value ? `${slug} ${value}` : slug);
    }
    Object.assign(row, { status: "applied", result: parts.join(", ") || t("NoEffect") });
    await writeRows(message, card);
}
