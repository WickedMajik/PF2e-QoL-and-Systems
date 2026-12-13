/**
 * Forge: component crafting of weapons. A mold, a metal and components become a real PF2e weapon.
 * The rules are in rules.js, the content in data.js.
 */
import { MODULE_ID } from "../../config.js";
import * as core from "./core.js";
import * as enchant from "./enchant.js";
import { ForgeApp } from "./app.js";
import { ForgeGMApp } from "./gm-app.js";

export function registerSettings() {
    game.settings.register(MODULE_ID, core.S.enabled, {
        name: "PF2E_TWEAKS.Settings.ForgeEnabled.Name", hint: "PF2E_TWEAKS.Settings.ForgeEnabled.Hint",
        scope: "world", config: true, type: Boolean, default: true, requiresReload: true,
    });
    for (const key of [core.S.components, core.S.molds]) {
        game.settings.register(MODULE_ID, key, { scope: "world", config: false, type: Array, default: [], onChange: () => ForgeApp.refreshAll() });
    }
}

export function ready() {
    if (!core.enabled()) return;
    Hooks.on("renderCharacterSheetPF2e", onRenderSheet);
    const refresh = (item) => { if (item.actor) ForgeApp.refreshFor(item.actor); };
    for (const hook of ["createItem", "updateItem", "deleteItem"]) Hooks.on(hook, refresh);

    Hooks.on("createItem", enchant.onCreateItem);
    Hooks.on("deleteItem", enchant.onDeleteItem);

    Hooks.on("renderActorDirectory", addButton);
    if (ui.actors?.rendered) addButton(ui.actors, ui.actors.element);

    const module = game.modules.get(MODULE_ID);
    if (module) module.api = { ...(module.api ?? {}), forge: { open: (actor) => ForgeApp.open(actor), components: () => ForgeGMApp.open() } };
}

function addButton(app, html) {
    if (!game.user.isGM) return;
    const root = html instanceof HTMLElement ? html : html?.[0];
    const bar = root?.querySelector(".header-actions, .directory-header .action-buttons");
    if (!bar || bar.querySelector("[data-pf2e-tweaks-forge]")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.pf2eTweaksForge = "";
    button.innerHTML = `<i class="fa-solid fa-hammer"></i> ${core.t("GMButton")}`;
    button.addEventListener("click", () => ForgeGMApp.open());
    bar.append(button);
}

/** A button in the sheet's Crafting tab */
function onRenderSheet(sheet, html) {
    try {
        const actor = sheet.actor;
        if (actor?.type !== "character" || !actor.isOwner) return;
        const root = html instanceof HTMLElement ? html : html?.[0] ?? sheet.element;
        const header = root?.querySelector(".tab[data-tab=crafting] .known-formulas > header");
        if (!header || header.parentElement.querySelector("[data-pf2e-tweaks-forge]")) return;
        const box = document.createElement("div");
        box.className = "wm-fg-strip";
        box.dataset.pf2eTweaksForge = "";
        box.innerHTML = `<button type="button"><i class="fa-solid fa-hammer"></i> ${core.t("Button")}</button>`;
        box.querySelector("button").addEventListener("click", () => ForgeApp.open(actor));
        header.after(box);
    } catch (error) {
        console.error("PF2e WickedMajik | Forge button", error);
    }
}
