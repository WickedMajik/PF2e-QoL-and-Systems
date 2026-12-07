/**
 * Research feature: the PF2e (remaster) Research subsystem with a window for players and a topic editor for the GM.
 * Documents found in digs (consumables with research points) can be studied here.
 */
import { MODULE_ID } from "../../config.js";
import * as core from "./core.js";
import { ResearchApp } from "./app.js";

export const SETTING_ENABLED = "researchEnabled";

export function registerSettings() {
    game.settings.register(MODULE_ID, SETTING_ENABLED, {
        name: "PF2E_TWEAKS.Settings.ResearchEnabled.Name", hint: "PF2E_TWEAKS.Settings.ResearchEnabled.Hint",
        scope: "world", config: true, type: Boolean, default: true, requiresReload: true,
    });
    core.registerSettings();
}

export function ready() {
    if (!game.settings.get(MODULE_ID, SETTING_ENABLED)) return;
    core.registerSocket();
    if (game.user.isGM) core.ensureJournal().catch((e) => console.error("PF2e WickedMajik | could not create the research journal", e));

    // Tell everybody when new information is unlocked, and keep the window fresh
    let known = unlocked(core.getPublic());
    core.hooks.onChanged = () => {
        const now = unlocked(core.getPublic());
        for (const [id, n] of Object.entries(now.counts)) {
            if (id in known.counts && n > known.counts[id]) ui.notifications.info(core.t("Unlocked", { topic: now.names[id] }));
        }
        known = now;
        ResearchApp.refresh();
    };
    Hooks.on("updateJournalEntry", (doc) => { if (game.user.isGM && doc.getFlag(MODULE_ID, "research") !== undefined) ResearchApp.refresh(); });
    for (const hook of ["createItem", "updateItem", "deleteItem"]) Hooks.on(hook, () => ResearchApp.refresh());

    Hooks.on("renderActorDirectory", (app, html) => {
        const root = html instanceof HTMLElement ? html : html?.[0];
        const bar = root?.querySelector(".header-actions, .directory-header .action-buttons");
        if (!bar || bar.querySelector("[data-pf2e-tweaks-research]")) return;
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.pf2eTweaksResearch = "";
        button.innerHTML = `<i class="fa-solid fa-book-open"></i> ${core.t("OpenButton")}`;
        button.addEventListener("click", () => ResearchApp.open());
        bar.append(button);
    });

    const module = game.modules.get(MODULE_ID);
    if (module) module.api = { ...(module.api ?? {}), research: { open: () => ResearchApp.open() } };
}

function unlocked(pub) {
    const counts = {};
    const names = {};
    for (const id of pub.order) {
        counts[id] = pub.topics[id].thresholds.filter((th) => th.unlocked).length;
        names[id] = pub.topics[id].name;
    }
    return { counts, names };
}
