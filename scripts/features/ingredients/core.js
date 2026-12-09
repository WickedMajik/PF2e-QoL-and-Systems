import { MODULE_ID } from "../../config.js";
import { levelDC } from "../dig/loot.js";
import { INCOME_RANKS } from "../dig/data.js";
import { clampPool, copperToBatches, gatherBatches, spend } from "./math.js";

export const t = (key, data) => (data ? game.i18n.format(`PF2E_TWEAKS.Ingredients.${key}`, data) : game.i18n.localize(`PF2E_TWEAKS.Ingredients.${key}`));

export const S = { enabled: "ingredientsEnabled", multiplier: "ingredientsMultiplier", max: "ingredientsMax", pool: "ingredientsPool" };
const SOCKET = `module.${MODULE_ID}`;
export const RESOURCE_SLUG = "ingredient-batches";
const MIRROR_FLAG = "ingredientsMirror";
const USE_FLAG = "useIngredients";
export const ACTION_FLAG = "gatherIngredients";

export const enabled = () => game.settings.get(MODULE_ID, S.enabled);
export const maxBatches = () => game.settings.get(MODULE_ID, S.max);
export const getPool = () => clampPool(game.settings.get(MODULE_ID, S.pool), maxBatches());
export const useIngredients = (actor) => !!actor?.getFlag(MODULE_ID, USE_FLAG);

/* -------------------------------------------- */
/*  The pool: only the active GM client writes   */
/* -------------------------------------------- */

const replies = new Map();

export function registerSocket() {
    game.socket.on(SOCKET, async (msg) => {
        if (msg?.type === "ingredients-reply") return replies.get(msg.reqId)?.(msg.ok);
        if (msg?.type !== "ingredients" || !game.user.isActiveGM) return;
        const actor = game.actors.get(msg.actorId);
        const user = game.users.get(msg.userId);
        // players may only touch the pool for characters they own
        if (!user || !actor || !(user.isGM || actor.testUserPermission(user, "OWNER"))) return;
        const ok = await applyPool(msg.action, msg.amount);
        if (msg.reqId) game.socket.emit(SOCKET, { type: "ingredients-reply", reqId: msg.reqId, ok });
    });
}

async function applyPool(action, amount) {
    const n = Math.max(0, Math.floor(Number(amount) || 0));
    const pool = getPool();
    if (action === "add") await game.settings.set(MODULE_ID, S.pool, clampPool(pool + n, maxBatches()));
    else if (action === "set") await game.settings.set(MODULE_ID, S.pool, clampPool(n, maxBatches()));
    else if (action === "spend") {
        const r = spend(pool, n);
        if (!r.ok) return false;
        await game.settings.set(MODULE_ID, S.pool, r.pool);
    } else return false;
    return true;
}

/** Ask the active GM client to change the pool. Resolves to true when it was done. */
export function request(actor, action, amount) {
    if (game.user.isActiveGM) return applyPool(action, amount);
    if (!game.users.activeGM) { ui.notifications.warn(t("NoGM")); return Promise.resolve(false); }
    const reqId = foundry.utils.randomID();
    return new Promise((resolve) => {
        const done = (ok) => { clearTimeout(timer); replies.delete(reqId); resolve(!!ok); };
        const timer = setTimeout(() => done(false), 8000);
        replies.set(reqId, done);
        game.socket.emit(SOCKET, { type: "ingredients", userId: game.user.id, actorId: actor.id, reqId, action, amount });
    });
}

/* -------------------------------------------- */
/*  Mirror: a special resource on every character */
/* -------------------------------------------- */

const characters = () => game.actors.filter((a) => a.type === "character" && a.hasPlayerOwner);
const mirrorOf = (actor) => actor.items.find((i) => i.flags?.[MODULE_ID]?.[MIRROR_FLAG]);

function mirrorRules(value) {
    return [{ key: "SpecialResource", slug: RESOURCE_SLUG, label: t("Resource"), max: maxBatches(), value, renew: false }];
}

/** Active GM: make every character's resource match the pool */
export async function syncAll() {
    if (!game.user.isActiveGM) return;
    const pool = getPool();
    for (const actor of characters()) {
        try {
            const item = mirrorOf(actor);
            if (!item) {
                await actor.createEmbeddedDocuments("Item", [{
                    name: t("Resource"), type: "effect", img: "icons/svg/pill.svg",
                    system: { slug: RESOURCE_SLUG, description: { value: `<p>${t("ResourceHint")}</p>` }, duration: { value: -1, unit: "unlimited", expiry: null, sustained: false }, tokenIcon: { show: false }, rules: mirrorRules(pool) },
                    flags: { [MODULE_ID]: { [MIRROR_FLAG]: true } },
                }]);
                continue;
            }
            const rule = item.system.rules?.find((r) => r.key === "SpecialResource");
            if (rule?.value !== pool || rule?.max !== maxBatches()) await item.update({ "system.rules": mirrorRules(pool) });
        } catch (e) { console.error("PF2e WickedMajik | Ingredients sync", actor.name, e); }
    }
}

/** Active GM: a player or the HUD changed the resource number, so the pool follows it */
export async function onMirrorEdited(item) {
    if (!game.user.isActiveGM || !item.flags?.[MODULE_ID]?.[MIRROR_FLAG]) return;
    const value = item.system.rules?.find((r) => r.key === "SpecialResource")?.value;
    if (Number.isFinite(value) && clampPool(value, maxBatches()) !== getPool()) await applyPool("set", value);
    else syncAll();
}

export function refreshSheets() {
    for (const app of foundry.applications.instances.values()) {
        if (app.actor?.type === "character" && app.rendered) app.render();
    }
}

/* -------------------------------------------- */
/*  Gathering                                    */
/* -------------------------------------------- */

const RANKS = ["untrained", ...INCOME_RANKS];

async function pickSkill(actor) {
    const skills = Object.values(actor.skills ?? {}).filter((s) => s?.slug && s.rank >= 1);
    if (!skills.length) { ui.notifications.warn(t("NoSkill")); return null; }
    const options = skills.sort((a, b) => (a.slug === "crafting" ? -1 : b.slug === "crafting" ? 1 : b.rank - a.rank)).map((s) => `<option value="${s.slug}">${s.label ?? s.slug}</option>`).join("");
    const slug = await foundry.applications.api.DialogV2.prompt({
        window: { title: t("Gather") }, content: `<p>${t("PickSkill")}</p><div class="form-group"><select name="skill">${options}</select></div>`,
        ok: { label: t("Roll"), callback: (e, button) => button.form.elements.skill.value }, rejectClose: false,
    });
    return slug ? actor.skills[slug] : null;
}

/** Gather Ingredients: an Earn Income check at the character's level; the income becomes batches */
export async function gather(actor) {
    if (!enabled() || !actor?.isOwner) return;
    const statistic = await pickSkill(actor);
    if (!statistic) return;
    const level = actor.level ?? 1;
    const roll = await statistic.roll({ dc: { value: levelDC(level) }, extraRollOptions: ["action:gather-ingredients", "pf2e-tweaks:gather"] });
    const degree = roll?.options?.degreeOfSuccess;
    if (!Number.isInteger(degree)) return;
    const rank = RANKS[Math.min(4, Math.max(1, statistic.rank ?? 1))];
    const batches = gatherBatches({ level, rank, degree, multiplier: game.settings.get(MODULE_ID, S.multiplier) });
    if (batches > 0 && !(await request(actor, "add", batches))) return;
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p>${t("Gathered", { name: actor.name, n: batches, pool: getPool() })}</p>` });
}

/** The Gather Ingredients action item (given by the GM): using it from the sheet posts its card, which starts the roll */
export async function giveAction(actor) {
    if (actor.items.some((i) => i.flags?.[MODULE_ID]?.[ACTION_FLAG])) return ui.notifications.info(t("HasAction"));
    await actor.createEmbeddedDocuments("Item", [{
        name: t("Gather"), type: "action", img: "icons/svg/pill.svg",
        system: { actionType: { value: "action" }, actions: { value: null }, category: "exploration", traits: { value: ["exploration"], rarity: "common" }, description: { value: `<p>${t("ActionText")}</p>` }, slug: "gather-ingredients" },
        flags: { [MODULE_ID]: { [ACTION_FLAG]: true } },
    }]);
}

/** The chat card of the action item was posted by this client: start gathering */
export function onChatMessage(message) {
    if (!enabled() || message.author?.id !== game.user.id) return;
    const item = message.item;
    if (item?.flags?.[MODULE_ID]?.[ACTION_FLAG] && item.actor) gather(item.actor);
}

/* -------------------------------------------- */
/*  Paying for crafting                          */
/* -------------------------------------------- */

let armed = null;

/** A click on the crafting card's pay buttons arms the next coin removal to be paid in batches instead */
export function onRenderChat(message, html) {
    if (!enabled()) return;
    const root = html instanceof HTMLElement ? html : html?.[0];
    for (const button of root?.querySelectorAll('[data-action="pay-crafting-costs"], [data-action="lose-materials"]') ?? []) {
        button.addEventListener("click", () => {
            const actor = message.actor;
            armed = actor && useIngredients(actor) ? { actorId: actor.id, until: Date.now() + 5000 } : null;
        }, true);
    }
}

export function patchRemoveCoins() {
    const sample = (game.actors.party ?? game.actors.find((a) => a.type === "character"))?.inventory;
    const proto = sample && Object.getPrototypeOf(sample);
    if (!proto?.removeCoins) return console.warn("PF2e WickedMajik | Ingredients: could not find inventory.removeCoins");
    const mark = Symbol.for(`${MODULE_ID}.ingredientsPatched`);
    if (proto[mark]) return;
    const original = proto.removeCoins;
    proto.removeCoins = async function (coins, ...rest) {
        const actor = this.actor;
        if (!armed || armed.until < Date.now() || !actor || armed.actorId !== actor.id || !enabled() || !useIngredients(actor)) return original.call(this, coins, ...rest);
        armed = null;
        const cost = copperToBatches(coins?.copperValue ?? 0);
        if (cost > getPool()) { ui.notifications.warn(t("NotEnough", { cost, pool: getPool() })); return false; }
        const ok = await request(actor, "spend", cost);
        if (!ok) { ui.notifications.warn(t("NotEnough", { cost, pool: getPool() })); return false; }
        ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p>${t("Paid", { name: actor.name, n: cost, pool: getPool() })}</p>` });
        return true;
    };
    proto[mark] = true;
}

/* -------------------------------------------- */
/*  Craft tab                                    */
/* -------------------------------------------- */

export function onRenderSheet(sheet, html) {
    try {
        const actor = sheet.actor;
        if (!enabled() || actor?.type !== "character") return;
        const root = html instanceof HTMLElement ? html : html?.[0] ?? sheet.element;
        const controls = root?.querySelector(".tab[data-tab=crafting] .known-formulas header .controls");
        if (!controls || controls.querySelector("[data-pf2e-tweaks-ingredients]")) return;
        const box = document.createElement("div");
        box.className = "wm-ingredients";
        box.dataset.pf2eTweaksIngredients = "";
        const gm = game.user.isGM;
        box.innerHTML = `<span class="wm-ing-count" data-tooltip="${t("CountTip")}"><i class="fa-solid fa-mortar-pestle"></i> ${t("Count")}: <b>${getPool()}</b></span>
            <label class="wm-ing-use" data-tooltip="${t("UseTip")}"><input type="checkbox" ${useIngredients(actor) ? "checked" : ""}> ${t("Use")}</label>
            <button type="button" class="wm-ing-gather" data-tooltip="${t("GatherTip")}"><i class="fa-solid fa-leaf"></i> ${t("Gather")}</button>
            ${gm ? `<button type="button" class="wm-ing-give" data-tooltip="${t("GiveTip")}"><i class="fa-solid fa-plus"></i></button>` : ""}`;
        box.querySelector("input").addEventListener("change", (e) => actor.setFlag(MODULE_ID, USE_FLAG, e.currentTarget.checked));
        box.querySelector(".wm-ing-gather").addEventListener("click", () => gather(actor));
        box.querySelector(".wm-ing-give")?.addEventListener("click", () => giveAction(actor));
        controls.prepend(box);
    } catch (error) {
        console.error("PF2e WickedMajik | Ingredients craft tab", error);
    }
}
