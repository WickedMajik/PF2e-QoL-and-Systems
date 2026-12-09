/**
 * The Gilded Skull: everything that touches Foundry. Like the dig, the active GM client is the only one that writes:
 * it rolls spins, buys artifacts, pays gold and stores the pool. Players only ask over the module socket.
 */
import { MODULE_ID, t as rootT } from "../../config.js";
import { coinsToGold } from "./loot.js";
import { MAX_REEL_PRIZES, addToPrize, cleanChance, cleanQty, crownPrizes, normalizePrize, prizeName, reelPrizes, sourcesFor } from "./slot-prizes.js";
import { SPIN_MS, addTokens, emptySlot, isArtifact, migrate, newDay, outcomeByKey, spinSlot, wildLine } from "./slot-rules.js";

const SOCKET = `module.${MODULE_ID}`;
export const t = (key, data) => rootT(`Slot.${key}`, data);

/** Set by index.js so changes redraw the window */
export const hooks = { onChanged: () => {} };

const setting = (key) => game.settings.get(MODULE_ID, key);
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ""));

export function registerSettings() {
    for (const [key, def, loc] of [["slotSpinsPerDay", 3, "SpinsPerDay"], ["slotLuckyEvery", 15, "LuckyEvery"]]) {
        game.settings.register(MODULE_ID, key, {
            name: `PF2E_TWEAKS.Slot.Settings.${loc}.Name`, hint: `PF2E_TWEAKS.Slot.Settings.${loc}.Hint`,
            scope: "world", config: true, type: Number, default: def, onChange: () => hooks.onChanged(),
        });
    }
    for (const [key, loc, type, def, extra] of [
        ["slotLimitShared", "LimitShared", Boolean, true, { scope: "world" }],
        ["slotPartySpins", "PartySpins", Number, 10, { scope: "world" }],
        ["slotSound", "Sound", Boolean, true, { scope: "client" }],
        ["slotVolume", "Volume", Number, 0.6, { scope: "client", range: { min: 0, max: 1, step: 0.05 } }],
    ]) {
        game.settings.register(MODULE_ID, key, {
            name: `PF2E_TWEAKS.Slot.Settings.${loc}.Name`, hint: `PF2E_TWEAKS.Slot.Settings.${loc}.Hint`,
            config: true, type, default: def, ...extra, onChange: () => hooks.onChanged(),
        });
    }
    game.settings.register(MODULE_ID, "slotState", { scope: "world", config: false, type: Object, default: emptySlot(), onChange: () => hooks.onChanged() });
    game.settings.register(MODULE_ID, "slotItems", { scope: "world", config: false, type: Array, default: [], onChange: () => hooks.onChanged() });
}

export const getState = () => migrate(setting("slotState"));
/** The jackpot prizes, each one item or a bundle */
/** Prizes on the reels, for every client: the legend and the eyes show their icons */
export const reelPrizeList = () => reelPrizes(getPrizes());
export const getPrizes = () => foundry.utils.deepClone(setting("slotItems") ?? []).map(normalizePrize);
export const perDay = () => Math.max(0, Math.round(setting("slotSpinsPerDay")));
/** The shared limit, or null when every character has their own */
export const partySpins = () => (setting("slotLimitShared") ? Math.max(0, Math.round(setting("slotPartySpins"))) : null);
export const soundOn = () => !!setting("slotSound");
export const volume = () => (soundOn() ? Number(setting("slotVolume")) || 0 : 0);
export const toggleSound = () => game.settings.set(MODULE_ID, "slotSound", !soundOn());
export const luckyEvery = () => Math.max(0, Math.round(setting("slotLuckyEvery")));

export const partyActor = () => game.actors?.party ?? null;
export function partyMembers() {
    const members = partyActor()?.members?.filter((m) => m.type === "character") ?? [];
    return members.length ? members : game.actors.filter((a) => a.type === "character" && a.hasPlayerOwner);
}

const unitGold = (item) => {
    const price = item.system?.price;
    return price?.value ? coinsToGold(price.value) / (price.per || 1) : 0;
};

/** Artifacts in the party stash with what the skull pays for one of them (1 gp = 1 token) */
export function artifacts() {
    return Array.from(partyActor()?.items ?? [])
        .filter((item) => isArtifact({ type: item.type, flags: item.flags }, MODULE_ID))
        .map((item) => ({ id: item.id, name: item.name, img: item.img, quantity: item.system.quantity ?? 1, value: Math.floor(unitGold(item)) }))
        .filter((a) => a.quantity > 0 && a.value > 0);
}

/* ---------- writes run one after another, so two quick requests cannot overwrite each other ---------- */

let queue = Promise.resolve();
function serial(task) {
    const run = queue.then(task);
    queue = run.catch((error) => console.error("PF2e WickedMajik | Gilded Skull", error));
    return run;
}

const save = (state) => game.settings.set(MODULE_ID, "slotState", state);

export const setOpen = (open) => (game.user.isGM ? serial(() => save({ ...getState(), open: !!open })) : null);
export const grantTokens = (amount) => (game.user.isGM ? serial(() => save(addTokens(getState(), amount))) : null);
export async function startNewDay() {
    if (!game.user.isGM) return;
    await serial(() => save(newDay(getState())));
    ui.notifications.info(t("NewDayDone"));
}

/* ---------- requests ---------- */

let busyUntil = 0;

export function registerSocket() {
    game.socket.on(SOCKET, (message) => {
        if (message?.type === "slot" && game.user.isActiveGM) {
            const user = game.users.get(message.userId);
            if (user) handle(message.request, user);
        } else if (message?.type === "slotError" && message.userId === game.user.id) { // a refused request
            ui.notifications.warn(t(`Errors.${message.error}`));
        }
    });
}

/**
 * Anyone: {action: "spin", actorId} | {action: "sell", itemId} | {action: "sellAll"} | {action: "exchange", amount}
 */
export async function request(req) {
    if (game.user.isActiveGM) return handle(req, game.user);
    if (!game.users.activeGM) return ui.notifications.warn(t("Errors.NoGM"));
    game.socket.emit(SOCKET, { type: "slot", userId: game.user.id, request: req });
}

function refuse(user, error) {
    if (user.id === game.user.id) ui.notifications.warn(t(`Errors.${error}`));
    else game.socket.emit(SOCKET, { type: "slotError", userId: user.id, error });
}

function handle(req, user) {
    return serial(async () => {
        try {
            if (req?.action === "spin") return await spin(req.actorId, user);
            // the shop is for the party: the GM, or a player with a character in it while the skull is open
            if (!user.isGM && !partyMembers().some((a) => a.testUserPermission(user, "OWNER"))) return refuse(user, "NotAllowed");
            if (!user.isGM && !getState().open) return refuse(user, "Closed");
            if (!partyActor()) return refuse(user, "NoParty");
            if (req?.action === "sell") return await sell([req.itemId], false, user);
            if (req?.action === "sellAll") return await sell(artifacts().map((a) => a.id), true, user);
            if (req?.action === "exchange") return await exchange(req.amount, user);
        } catch (error) {
            console.error("PF2e WickedMajik | Gilded Skull request failed", error);
            refuse(user, "Delivery");
        }
    });
}

async function spin(actorId, user) {
    const actor = game.actors.get(actorId);
    if (!actor || !partyMembers().some((a) => a.id === actorId) || !(user.isGM || actor.testUserPermission(user, "OWNER"))) return refuse(user, "NotAllowed");
    const prizes = getPrizes();
    const items = crownPrizes(prizes).map((p) => ({ id: p.id, name: prizeName(p), img: p.items[0]?.img }));
    const result = spinSlot(getState(), {
        actorId, name: actor.name, party: partyMembers().map((a) => a.id), busyUntil, items, reelPrizes: reelPrizes(prizes),
        isGM: user.isGM, perDay: perDay(), partySpins: partySpins(), luckyEvery: luckyEvery(),
    });
    if (result.error) return refuse(user, result.error);
    const won = result.spin.prize.item && prizes.find((p) => p.id === result.spin.prize.item.id);
    if (won) await actor.createEmbeddedDocuments("Item", sourcesFor(won));
    busyUntil = Date.now() + SPIN_MS;
    await save(result.state);
    if (won?.once) await savePrizes(getPrizes().filter((p) => p.id !== won.id));
    announce(result.spin);
}

/** Sell one of each listed artifact, or whole stacks when `all` */
async function sell(ids, all, user) {
    const stock = artifacts().filter((a) => ids.includes(a.id));
    if (!stock.length) return refuse(user, "Gone");
    const party = partyActor();
    let tokens = 0;
    const sold = [];
    const remove = [];
    const update = [];
    for (const a of stock) {
        const count = all ? a.quantity : 1;
        tokens += a.value * count;
        sold.push(count > 1 ? `${a.name} ×${count}` : a.name);
        if (count >= a.quantity) remove.push(a.id);
        else update.push({ _id: a.id, "system.quantity": a.quantity - count });
    }
    if (update.length) await party.updateEmbeddedDocuments("Item", update);
    if (remove.length) await party.deleteEmbeddedDocuments("Item", remove);
    await save(addTokens(getState(), tokens));
    chat(`<p>${t("Chat.Sold", { who: esc(user.name), what: esc(sold.join(", ")), n: tokens })}</p>`);
}

/** Tokens back into gold, into the party stash */
async function exchange(amount, user) {
    const state = getState();
    if (!Number.isInteger(amount) || amount < 1 || amount > state.pool) return refuse(user, "BadAmount");
    await partyActor().inventory.addCurrency({ gp: amount });
    await save(addTokens(state, -amount));
    chat(`<p>${t("Chat.Exchanged", { who: esc(user.name), n: amount })}</p>`);
}

function chat(html) {
    return ChatMessage.create({ content: `<div class="pf2e-tweaks-dig-card"><h3>${t("Title")}</h3>${html}</div>`, speaker: { alias: t("Title") } });
}

/** Jackpots, lucky spins and Shared Feasts go to chat, after the eyes have stopped */
function announce(result) {
    if (!["jackpot", "feast", "wild"].includes(result.outcome) && !result.outcome.startsWith("item:") && result.type !== "lucky") return;
    setTimeout(() => {
        const lucky = result.type === "lucky" ? `<p><em>${t("Chat.Lucky")}</em></p>` : "";
        chat(`${lucky}<p>${resultText(result, esc)}</p>`);
    }, SPIN_MS);
}

export function resultText(result, clean = (s) => s) {
    const { prize, outcome } = result;
    const name = clean(result.name);
    const title = t(`Outcome.${result.wild ? "wild" : outcome}`);
    const effect = result.wild ? wildLine(result.wild) : outcomeByKey(outcome);
    const key = result.wild ?? outcome;
    if (prize.item) return t("Result.item", { name, item: clean(prize.item.name) });
    if (outcome === "jackpot") return t("Result.jackpot", { name, n: prize.tokens });
    if (prize.tokens > 0) return t(prize.doubled ? "Result.doubled" : "Result.gain", { name, title, n: prize.tokens });
    if (prize.free > 0) return t("Result.free", { name, title, n: prize.free });
    if (effect?.lose) return t("Result.curse", { name, n: prize.lost });
    if (["gaze", "feast", "omen"].includes(key)) return t(`Result.${key}`, { name });
    return t("Result.nothing", { name });
}

/* ---------- GM: jackpot prizes ---------- */

const savePrizes = (prizes) => game.settings.set(MODULE_ID, "slotItems", prizes);

/** Edits share the spin queue, so a prize cannot change while it is being won */
const editPrizes = (change) => (game.user.isGM ? serial(() => savePrizes(change(getPrizes()))) : null);
const editPrize = (id, change) => editPrizes((prizes) => prizes.map((p) => (p.id === id ? change(p) : p)));

/**
 * A dropped item becomes a new prize, or joins the bundle `prizeId`.
 * A copy is kept, so the prize survives if the original is deleted.
 */
export async function addItem(uuid, prizeId = null) {
    if (!game.user.isGM) return;
    const item = await fromUuid(uuid);
    if (!item || !(item instanceof Item.implementation)) return;
    if (item.flags?.[MODULE_ID]?.resonatorComponent) return ui.notifications.warn(t("Errors.Component"));
    const source = item.toObject();
    for (const key of ["_id", "folder", "sort", "ownership"]) delete source[key];
    const entry = { id: foundry.utils.randomID(), name: item.name, img: item.img, qty: cleanQty(source.system?.quantity), source };
    await editPrizes((prizes) => (prizes.some((p) => p.id === prizeId)
        ? prizes.map((p) => (p.id === prizeId ? addToPrize(p, entry) : p))
        : [...prizes, { id: foundry.utils.randomID(), title: "", once: true, items: [entry] }]));
    ui.notifications.info(t("Added", { name: item.name }));
}

export const setPrizeOnce = (id, once) => editPrize(id, (p) => ({ ...p, once }));
export const setPrizeTitle = (id, title) => editPrize(id, (p) => ({ ...p, title: String(title).trim().slice(0, 60) }));
export const setItemQty = (id, itemId, qty) => editPrize(id, (p) => ({ ...p, items: p.items.map((i) => (i.id === itemId ? { ...i, qty: cleanQty(qty) } : i)) }));
export const setPrizeHidden = (id, hidden) => editPrize(id, (p) => ({ ...p, hidden: !!hidden }));
export const setPrizeChance = (id, chance) => editPrize(id, (p) => ({ ...p, chance: cleanChance(chance) }));
/** Put a prize on the reels (limited to MAX_REEL_PRIZES) or take it off */
export const setPrizeReel = (id, reel) => editPrizes((prizes) => {
    if (reel && prizes.filter((p) => p.reel && p.id !== id).length >= MAX_REEL_PRIZES) {
        ui.notifications.warn(t("Errors.MaxReels"));
        return prizes;
    }
    return prizes.map((p) => (p.id === id ? { ...p, reel: !!reel } : p));
});
export const removePrize = (id) => editPrizes((prizes) => prizes.filter((p) => p.id !== id));

/** Take one item out of a bundle; an empty prize goes away */
export const removeFromPrize = (id, itemId) => editPrizes((prizes) => prizes
    .map((p) => (p.id === id ? { ...p, items: p.items.filter((i) => i.id !== itemId) } : p))
    .filter((p) => p.items.length));
