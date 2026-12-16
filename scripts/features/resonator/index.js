/**
 * Resonator feature: every character gets a device with a Lens, a Regulator and a Core slot. Components dug up in the
 * Dig go into the slots; matching components unlock a set ability. The device is changed only during daily preparations.
 */
import { MODULE_ID } from "../../config.js";
import * as core from "./core.js";
import { ResonatorApp } from "./app.js";
import * as brew from "./brew.js";
import { ensureGuide } from "./guide.js";

export const SETTING_ENABLED = "resonatorEnabled";

export function registerSettings() {
    game.settings.register(MODULE_ID, SETTING_ENABLED, {
        name: "PF2E_TWEAKS.Settings.ResonatorEnabled.Name", hint: "PF2E_TWEAKS.Settings.ResonatorEnabled.Hint",
        scope: "world", config: true, type: Boolean, default: true, requiresReload: true,
    });
    // the party's components that are not installed anywhere (plain data, not items)
    game.settings.register(MODULE_ID, core.POOL_SETTING, {
        scope: "world", config: false, type: Array, default: [], onChange: () => ResonatorApp.refreshAll(),
    });
}

export function ready() {
    if (!game.settings.get(MODULE_ID, SETTING_ENABLED)) return;
    core.registerSocket();
    brew.registerHooks();
    ensureGuide().catch((e) => console.error("PF2e WickedMajik | Resonator guide", e));
    core.cleanup().catch((e) => console.error("PF2e WickedMajik | Resonator cleanup", e));
    Hooks.on("pf2e.restForTheNight", (actor) => Promise.all([core.onRest(actor), brew.clear(actor)]).catch((e) => console.error("PF2e WickedMajik | Resonator rest", e)));
    Hooks.on("renderCharacterSheetPF2e", onRenderSheet);
    // every open window lists what the others wear, so any device or wearer change redraws them all
    const refresh = (item) => { if (item.actor && item.flags?.[MODULE_ID]?.resonator) ResonatorApp.refreshAll(); };
    Hooks.on("updateItem", (item) => { refresh(item); if (item.actor && item.flags?.[MODULE_ID]?.resonatorAction === "chemist") ResonatorApp.refreshFor(item.actor); });
    Hooks.on("createItem", refresh);
    Hooks.on("deleteItem", refresh);
    Hooks.on("updateActor", (actor, changes) => { if ("name" in changes) ResonatorApp.refreshAll(); });
    Hooks.on("deleteActor", () => ResonatorApp.refreshAll());

    const module = game.modules.get(MODULE_ID);
    if (module) module.api = { ...(module.api ?? {}), resonator: { open: (actor) => ResonatorApp.open(actor), give: (actor) => core.giveDevice(actor), pool: core.getPool } };
}

/** A strip at the top of the inventory tab: opens the device (the GM can also hand one out) */
function onRenderSheet(sheet, html) {
    try {
        const actor = sheet.actor;
        if (actor?.type !== "character") return;
        const root = html instanceof HTMLElement ? html : html?.[0] ?? sheet.element;
        // the tab's content, not the icon in the navigation bar (which has the same data-tab)
        const tab = [...(root?.querySelectorAll('[data-tab="inventory"]') ?? [])].find((el) => !el.closest("nav") && !["A", "BUTTON"].includes(el.tagName) && !el.classList.contains("item") && el.children.length > 1);
        if (!tab || tab.querySelector("[data-pf2e-tweaks-resonator]")) return;
        const device = core.findDevice(actor);
        if (!device && !game.user.isGM) return;
        const filled = device ? Object.values(core.slotted(device)).filter(Boolean).length : 0;
        const strip = document.createElement("div");
        strip.className = "wm-inv-strip";
        strip.dataset.pf2eTweaksResonator = "";
        strip.innerHTML = `<button type="button" class="wm-inv-button"><i class="fa-solid fa-microchip"></i> ${core.t("Button")}</button>
            <span class="wm-inv-slots">${["lens", "regulator", "core"].map((s, n) => `<i class="wm-inv-led${n < filled ? " on" : ""}"></i>`).join("")}</span>
            <span class="wm-inv-text">${device ? core.t("StripCount", { n: filled }) : core.t("StripNone")}</span>`;
        strip.querySelector("button").addEventListener("click", async () => {
            if (!core.findDevice(actor)) await core.giveDevice(actor);
            ResonatorApp.open(actor);
        });
        tab.prepend(strip);
    } catch (error) {
        console.error("PF2e WickedMajik | Resonator button", error);
    }
}
