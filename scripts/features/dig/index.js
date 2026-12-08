/**
 * Dig feature (archaeology / gacha): a shared window where the party spends a day digging for finds.
 * See core.js for the rules and loot.js for the numbers.
 */
import { MODULE_ID } from "../../config.js";
import * as core from "./core.js";
import { DigApp } from "./app.js";
import * as finds from "./finds.js";
import * as slot from "./slot-core.js";
import { SlotApp } from "./slot-app.js";

export const SETTING_ENABLED = "digEnabled";

export function registerSettings() {
    game.settings.register(MODULE_ID, SETTING_ENABLED, {
        name: "PF2E_TWEAKS.Settings.DigEnabled.Name", hint: "PF2E_TWEAKS.Settings.DigEnabled.Hint",
        scope: "world", config: true, type: Boolean, default: true, requiresReload: true,
    });
    core.registerSettings();
    slot.registerSettings();
}

export function ready() {
    if (!game.settings.get(MODULE_ID, SETTING_ENABLED)) return;
    core.registerSocket();
    slot.registerSocket();

    // the GM opening the machine shows it to everybody, closing it takes it away from the players
    let wasOpen = slot.getState().open;
    slot.hooks.onChanged = () => {
        const open = slot.getState().open;
        if (open && !wasOpen) SlotApp.open();
        else if (!open && wasOpen && !game.user.isGM) SlotApp.instance?.close();
        else SlotApp.refresh();
        wasOpen = open;
    };
    // the shop lists the party stash, so redraw when it changes
    for (const hook of ["createItem", "updateItem", "deleteItem"]) {
        Hooks.on(hook, (item) => { if (item.parent && item.parent === slot.partyActor()) SlotApp.refresh(); });
    }
    const openSlot = () => {
        if (!game.user.isGM && !slot.getState().open) return ui.notifications.info(slot.t("Errors.Closed"));
        return SlotApp.open();
    };
    if (game.user.isGM) finds.ensureFolder().then(() => finds.seedPack()).catch((e) => console.error("PF2e WickedMajik | Dig Finds setup failed", e));

    // The window opens by itself on everybody's screen when the GM starts a dig, and redraws on every change
    let previousPhase = core.getState().phase;
    core.hooks.onStateChanged = (state) => {
        const phase = state?.phase ?? "idle";
        if ((previousPhase === "idle" && phase === "rolling") || (previousPhase === "review" && phase === "revealed")) DigApp.open();
        else DigApp.refresh();
        previousPhase = phase;
    };

    // A button in the Actors sidebar for everybody, plus an API for macros
    Hooks.on("renderActorDirectory", (app, html) => {
        const root = html instanceof HTMLElement ? html : html?.[0];
        const bar = root?.querySelector(".header-actions, .directory-header .action-buttons");
        if (!bar || bar.querySelector("[data-pf2e-tweaks-dig]")) return;
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.pf2eTweaksDig = "";
        button.innerHTML = `<i class="fa-solid fa-trowel"></i> ${core.t("OpenButton")}`;
        button.addEventListener("click", () => DigApp.open());
        bar.append(button);
        const skull = document.createElement("button");
        skull.type = "button";
        skull.dataset.pf2eTweaksSlot = "";
        skull.innerHTML = `<i class="fa-solid fa-skull"></i> ${slot.t("OpenButton")}`;
        skull.addEventListener("click", openSlot);
        bar.append(skull);
    });

    const module = game.modules.get(MODULE_ID);
    if (module) module.api = { ...(module.api ?? {}), dig: { open: () => DigApp.open(), state: core.getState }, slot: { open: openSlot, state: slot.getState } };
}
