/**
 * Chemist set, Foundry side: brew a basic alchemical item from the PF2e equipment compendium, and clear it away when it runs out.
 * Players can create items on their own character, so no socket is needed. The active GM client removes expired items.
 */
import { MODULE_ID } from "../../config.js";
import * as core from "./core.js";
import { BREW_PACK, brewChoices, expiryFor, isExpired } from "./brew-rules.js";

const FLAG = "resonatorBrew";
const flagOf = (item, name) => item?.flags?.[MODULE_ID]?.[name] ?? null;

/** How many Chemist components are installed in the character's device */
export const chemistPieces = (actor) => {
    const device = core.findDevice(actor);
    return device ? Object.values(core.slotted(device)).filter((c) => c?.set === "chemist").length : 0;
};

/** The set ability's action item; its frequency tracks the daily use (PF2e resets it on rest) */
const abilityItem = (actor) => actor.items.find((i) => flagOf(i, "resonatorAction") === "chemist") ?? null;

/** Brews left today, or null when the ability is not unlocked */
export function brewsLeft(actor) {
    if (chemistPieces(actor) < 2) return null;
    const item = abilityItem(actor);
    return item ? Number(item.system.frequency?.value ?? 0) : null;
}

/** Where the game is now, in the shape the pure rules want */
function momentNow() {
    const c = game.combat;
    return { now: Date.now(), combat: c?.started ? { id: c.id, round: c.round, turn: c.turn } : null };
}

/** The player picks an item and it is created on the character */
export async function brew(actor) {
    const pieces = chemistPieces(actor);
    const choices = brewChoices(pieces);
    const ability = abilityItem(actor);
    if (!choices.length || !ability) return ui.notifications.warn(core.t("BrewNeed"));
    const left = Number(ability.system.frequency?.value ?? 0);
    if (left <= 0) return ui.notifications.warn(core.t("BrewNone"));

    const options = choices.map((c) => `<option value="${c.id}">${foundry.utils.escapeHTML(c.name)}</option>`).join("");
    const chosen = await foundry.applications.api.DialogV2.prompt({
        window: { title: core.t("BrewTitle"), icon: "fa-solid fa-flask" },
        content: `<p>${core.t("BrewPick", { n: left })}</p><div class="form-group"><select name="choice">${options}</select></div>`,
        ok: { label: core.t("Brew"), icon: "fa-solid fa-flask", callback: (event, button) => button.form.elements.choice.value },
        rejectClose: false,
    });
    const choice = choices.find((c) => c.id === chosen);
    if (!choice) return;

    const pack = game.packs.get(BREW_PACK);
    const doc = await pack?.getDocument(choice.id);
    if (!doc) return ui.notifications.error(core.t("BrewMissing", { name: choice.name }));
    const source = doc.toObject();
    delete source._id;
    delete source.folder;
    delete source.sort;
    source.system.quantity = 1;

    const combat = game.combat?.started ? game.combat : null;
    const ownTurn = combat ? combat.turns.findIndex((t) => t.actorId === actor.id) : -1;
    const expiry = expiryFor({ now: Date.now(), combat: combat ? { id: combat.id, round: combat.round } : null, ownTurn });
    source.flags = { ...(source.flags ?? {}), [MODULE_ID]: { ...(source.flags?.[MODULE_ID] ?? {}), [FLAG]: expiry } };
    await actor.createEmbeddedDocuments("Item", [source]);
    await ability.update({ "system.frequency.value": left - 1 });
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p><i class="fa-solid fa-flask"></i> ${core.t("BrewChat", { name: foundry.utils.escapeHTML(actor.name), item: foundry.utils.escapeHTML(choice.name) })}</p>` });
}

/** Active GM: delete every brewed item that has run out (`state` can be forced, for example when a combat was just deleted) */
export async function sweep(state = momentNow()) {
    if (!game.user.isActiveGM) return;
    for (const actor of game.actors) {
        const done = actor.items.filter((i) => isExpired(flagOf(i, FLAG), state)).map((i) => i.id);
        if (done.length) await actor.deleteEmbeddedDocuments("Item", done);
    }
}

/** After a night's rest nothing brewed is left over */
export async function clear(actor) {
    const ids = actor?.items.filter((i) => flagOf(i, FLAG)).map((i) => i.id) ?? [];
    if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
}

export function registerHooks() {
    const safe = (fn) => (...args) => fn(...args).catch((e) => console.error("PF2e WickedMajik | Chemist brew", e));
    // using the Quick Brew action from the sheet only posts its card: open the brew window from that card
    Hooks.on("createChatMessage", safe(async (message) => {
        if (message.author?.id !== game.user.id) return;
        const uuid = message.flags?.pf2e?.origin?.uuid;
        if (!uuid || !uuid.includes("Item")) return;
        const item = await fromUuid(uuid);
        if (!item?.actor || flagOf(item, "resonatorAction") !== "chemist") return;
        await brew(item.actor);
    }));
    Hooks.on("updateCombat", safe(async (combat, changes) => { if ("round" in changes || "turn" in changes) await sweep(); }));
    Hooks.on("deleteCombat", safe(async () => sweep({ now: Date.now(), combat: null })));
    // out of combat a brew lasts a minute of real time: look every few seconds
    setInterval(() => sweep().catch((e) => console.error("PF2e WickedMajik | Chemist brew", e)), 10_000);
    sweep().catch(() => {});
}
