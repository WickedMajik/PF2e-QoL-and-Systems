/**
 * The Gilded Skull: everything that touches Foundry. Like the dig, the active GM client is the only one that writes:
 * it rolls the spin, pays the prize and stores the wallets. Players only ask over the module socket.
 */
import { MODULE_ID, t as rootT } from "../../config.js";
import { goldToCoins } from "./loot.js";
import { SPIN_MS, addTokens, emptySlot, spinSlot, walletOf } from "./slot-rules.js";

const SOCKET = `module.${MODULE_ID}`;
export const t = (key, data) => rootT(`Slot.${key}`, data);

/** Set by index.js so changes redraw the window */
export const hooks = { onChanged: () => {} };

const setting = (key) => game.settings.get(MODULE_ID, key);

export function registerSettings() {
    for (const [key, def, loc] of [["slotGoldPerToken", 7, "GoldPerToken"], ["slotLuckyEvery", 10, "LuckyEvery"]]) {
        game.settings.register(MODULE_ID, key, {
            name: `PF2E_TWEAKS.Slot.Settings.${loc}.Name`, hint: `PF2E_TWEAKS.Slot.Settings.${loc}.Hint`,
            scope: "world", config: true, type: Number, default: def, onChange: () => hooks.onChanged(),
        });
    }
    game.settings.register(MODULE_ID, "slotState", { scope: "world", config: false, type: Object, default: emptySlot(), onChange: () => hooks.onChanged() });
    game.settings.register(MODULE_ID, "slotItems", { scope: "world", config: false, type: Array, default: [], onChange: () => hooks.onChanged() });
}

export const getState = () => ({ ...emptySlot(), ...(setting("slotState") ?? {}) });
export const getItems = () => foundry.utils.deepClone(setting("slotItems") ?? []);
export const luckyEvery = () => Math.max(0, Math.round(setting("slotLuckyEvery")));
export const wallet = (actorId) => walletOf(getState(), actorId);

/* ---------- writes run one after another, so two quick requests cannot overwrite each other ---------- */

let queue = Promise.resolve();
function serial(task) {
    const run = queue.then(task);
    queue = run.catch((error) => console.error("PF2e WickedMajik | Gilded Skull", error));
    return run;
}

const save = (state) => game.settings.set(MODULE_ID, "slotState", state);

/** GM client: add tokens, {actorId: amount} */
export const grantTokens = (grants) => serial(() => save(addTokens(getState(), grants)));

export const setOpen = (open) => (game.user.isGM ? serial(() => save({ ...getState(), open: !!open })) : null);

/* ---------- spinning ---------- */

let busyUntil = 0;

export function registerSocket() {
    game.socket.on(SOCKET, (message) => {
        if (message?.type === "slot" && game.user.isActiveGM) {
            const user = game.users.get(message.userId);
            if (user) spin(message.actorId, user);
        } else if (message?.type === "slotError" && message.userId === game.user.id) { // a refused request
            ui.notifications.warn(t(`Errors.${message.error}`));
        }
    });
}

/** Anyone: spin one token of this character */
export async function requestSpin(actorId) {
    if (game.user.isActiveGM) return spin(actorId, game.user);
    if (!game.users.activeGM) return ui.notifications.warn(t("Errors.NoGM"));
    game.socket.emit(SOCKET, { type: "slot", userId: game.user.id, actorId });
}

function refuse(user, error) {
    if (user.id === game.user.id) ui.notifications.warn(t(`Errors.${error}`));
    else game.socket.emit(SOCKET, { type: "slotError", userId: user.id, error });
}

function spin(actorId, user) {
    return serial(async () => {
        const actor = game.actors.get(actorId);
        if (!actor || !(user.isGM || actor.testUserPermission(user, "OWNER"))) return refuse(user, "NotAllowed");
        const items = getItems();
        const result = spinSlot(getState(), {
            actorId, name: actor.name, busyUntil, items, isGM: user.isGM,
            perToken: Number(setting("slotGoldPerToken")) || 0, luckyEvery: luckyEvery(),
        });
        if (result.error) return refuse(user, result.error);
        const { prize } = result.spin;
        const won = prize.item && items.find((i) => i.id === prize.item.id);
        try {
            if (prize.gold > 0) await actor.inventory.addCurrency(goldToCoins(prize.gold));
            if (won) await actor.createEmbeddedDocuments("Item", [foundry.utils.deepClone(won.source)]);
        } catch (error) {
            console.error("PF2e WickedMajik | Gilded Skull prize failed", error);
            return ui.notifications.error(t("Errors.Delivery"));
        }
        busyUntil = Date.now() + SPIN_MS;
        await save(result.state);
        if (won?.once) await game.settings.set(MODULE_ID, "slotItems", items.filter((i) => i.id !== won.id));
        announce(result.spin);
    });
}

/** Only jackpots and lucky spins go to chat, after the eyes have stopped */
function announce(spin) {
    if (spin.outcome !== "jackpot" && !spin.lucky) return;
    setTimeout(() => {
        const esc = foundry.utils.escapeHTML;
        const lucky = spin.lucky ? `<p><em>${t("Chat.Lucky")}</em></p>` : "";
        ChatMessage.create({ content: `<div class="pf2e-tweaks-dig-card"><h3>${t("Title")}</h3>${lucky}<p>${resultText(spin, esc)}</p></div>`, speaker: { alias: t("Title") } });
    }, SPIN_MS);
}

export function resultText(spin, esc = (s) => s) {
    const { prize, outcome } = spin;
    const name = esc(spin.name);
    if (outcome === "jackpot") return prize.item ? t("Result.jackpot", { name, item: esc(prize.item.name) }) : t("Result.jackpotGold", { name, gp: prize.gold });
    if (prize.gold > 0) return t("Result.gold", { name, gp: prize.gold });
    if (prize.tokens > 0) return t("Result.tokens", { name, n: prize.tokens });
    return t("Result.nothing", { name });
}

/* ---------- GM: jackpot items ---------- */

/** Keep a copy of a dropped item, so the prize survives if the original is deleted */
export async function addItem(uuid) {
    if (!game.user.isGM) return;
    const item = await fromUuid(uuid);
    if (!item || !(item instanceof Item.implementation)) return;
    if (item.flags?.[MODULE_ID]?.resonatorComponent) return ui.notifications.warn(t("Errors.Component"));
    const source = item.toObject();
    for (const key of ["_id", "folder", "sort", "ownership"]) delete source[key];
    const entry = { id: foundry.utils.randomID(), name: item.name, img: item.img, once: true, source };
    await game.settings.set(MODULE_ID, "slotItems", [...getItems(), entry]);
    ui.notifications.info(t("Added", { name: item.name }));
}

export async function setItemOnce(id, once) {
    if (!game.user.isGM) return;
    await game.settings.set(MODULE_ID, "slotItems", getItems().map((i) => (i.id === id ? { ...i, once } : i)));
}

export async function removeItem(id) {
    if (!game.user.isGM) return;
    await game.settings.set(MODULE_ID, "slotItems", getItems().filter((i) => i.id !== id));
}
