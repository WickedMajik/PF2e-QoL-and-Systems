/**
 * Alchemy: brew bombs and elixirs from ingredients instead of buying them. One base ingredient decides what is
 * made; modifiers add effects. Rules in rules.js, content in data.js.
 */
import { MODULE_ID } from "../../config.js";
import * as core from "./core.js";
import { AlchemyApp } from "./app.js";
import { AlchemyGMApp } from "./gm-app.js";
import * as riders from "./riders.js";

export function registerSettings() {
    game.settings.register(MODULE_ID, core.S.enabled, {
        name: "PF2E_TWEAKS.Settings.AlchemyEnabled.Name", hint: "PF2E_TWEAKS.Settings.AlchemyEnabled.Hint",
        scope: "world", config: true, type: Boolean, default: true, requiresReload: true,
    });
    game.settings.register(MODULE_ID, core.S.gather, {
        name: "PF2E_TWEAKS.Settings.AlchemyGather.Name", hint: "PF2E_TWEAKS.Settings.AlchemyGather.Hint",
        scope: "world", config: true, type: Boolean, default: true,
    });
}

export function ready() {
    if (!core.enabled()) return;
    Hooks.on("renderCharacterSheetPF2e", onRenderSheet);
    const refresh = (item) => { if (item.actor) AlchemyApp.refreshFor(item.actor); };
    for (const hook of ["createItem", "updateItem", "deleteItem"]) Hooks.on(hook, refresh);
    Hooks.on("renderActorDirectory", addButton);
    if (ui.actors?.rendered) addButton(ui.actors, ui.actors.element);
    wrapConsume();
    riders.registerSocket();
    Hooks.on("renderChatMessageHTML", riders.onRenderChat);

    const module = game.modules.get(MODULE_ID);
    if (module) module.api = { ...(module.api ?? {}), alchemy: { open: (actor) => AlchemyApp.open(actor), ingredients: () => AlchemyGMApp.open(), give: (actor, id, tier = 1, n = 1) => core.giveIngredient(actor, id, tier, n) } };
}

/** Drinking an elixir made here also gives its effect. libWrapper when present, so other modules wrapping `consume` cooperate. */
function wrapConsume() {
    const target = "CONFIG.PF2E.Item.documentClasses.consumable.prototype.consume";
    if (globalThis.libWrapper?.register) {
        libWrapper.register(MODULE_ID, target, function (wrapped, ...args) { return core.onConsume(this, () => wrapped(...args)); }, "WRAPPER");
        return;
    }
    const proto = CONFIG.PF2E?.Item?.documentClasses?.consumable?.prototype;
    if (!proto?.consume) return console.warn("PF2e WickedMajik | Alchemy: could not reach the consumable class");
    const original = proto.consume;
    proto.consume = function (...args) { return core.onConsume(this, () => original.apply(this, args)); };
}

function addButton(app, html) {
    if (!game.user.isGM) return;
    const root = html instanceof HTMLElement ? html : html?.[0];
    const bar = root?.querySelector(".header-actions, .directory-header .action-buttons");
    if (!bar || bar.querySelector("[data-pf2e-tweaks-alchemy]")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.pf2eTweaksAlchemy = "";
    button.innerHTML = `<i class="fa-solid fa-seedling"></i> ${core.t("GMButton")}`;
    button.addEventListener("click", () => AlchemyGMApp.open());
    bar.append(button);
}

/** A button in the sheet's Crafting tab */
function onRenderSheet(sheet, html) {
    try {
        const actor = sheet.actor;
        if (actor?.type !== "character" || !actor.isOwner) return;
        const root = html instanceof HTMLElement ? html : html?.[0] ?? sheet.element;
        const header = root?.querySelector(".tab[data-tab=crafting] .known-formulas > header");
        if (!header || header.parentElement.querySelector("[data-pf2e-tweaks-alchemy]")) return;
        const box = document.createElement("div");
        box.className = "wm-al-strip";
        box.dataset.pf2eTweaksAlchemy = "";
        box.innerHTML = `<button type="button"><i class="fa-solid fa-flask"></i> ${core.t("Button")}</button>`;
        box.querySelector("button").addEventListener("click", () => AlchemyApp.open(actor));
        header.after(box);
    } catch (error) {
        console.error("PF2e WickedMajik | Alchemy button", error);
    }
}
