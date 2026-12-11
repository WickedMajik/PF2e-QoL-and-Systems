/**
 * Battle Effects: environmental and room effects that act during a whole encounter (poison gas, falling ceiling,
 * ley lines). The GM builds and activates them; checks, damage and conditions are handled from chat cards.
 */
import { MODULE_ID } from "../../config.js";
import * as core from "./core.js";
import { BattleApp } from "./app.js";
import { enrichDescriptions, renderHud } from "./hud.js";
import { cardHtml } from "./view.js";

function changed() {
    renderHud();
    BattleApp.refresh();
}

export function registerSettings() {
    game.settings.register(MODULE_ID, core.S.enabled, {
        name: "PF2E_TWEAKS.Settings.BattleEnabled.Name", hint: "PF2E_TWEAKS.Settings.BattleEnabled.Hint",
        scope: "world", config: true, type: Boolean, default: true, requiresReload: true,
    });
    game.settings.register(MODULE_ID, core.S.state, { scope: "world", config: false, type: Object, default: {}, onChange: changed });
    game.settings.register(MODULE_ID, core.S.library, { scope: "world", config: false, type: Array, default: [], onChange: () => BattleApp.refresh() });
}

function onRenderChat(message, html) {
    const card = core.cardOf(message);
    if (!card) return;
    const root = html instanceof HTMLElement ? html : html?.[0];
    const content = root?.querySelector(".message-content");
    if (!content) return;
    const full = card.def.visibility === "full";
    content.innerHTML = cardHtml(card, {
        isGM: game.user.isGM,
        owns: (row) => core.ownsRow(row),
        hero: (row) => core.canHero(row),
        showRules: game.user.isGM || full,
        showDamage: full,
    }, core.t);
    enrichDescriptions(content);
    for (const button of content.querySelectorAll("[data-be]")) {
        button.addEventListener("click", (event) => {
            event.preventDefault();
            const option = button.dataset.option === undefined ? undefined : Number(button.dataset.option);
            core.cardAction(message, button.dataset.be, button.dataset.row, event, option);
        });
    }
}

export function ready() {
    if (!core.enabled()) return;
    core.registerSocket();
    core.registerTriggers();
    Hooks.on("renderChatMessageHTML", onRenderChat);
    // messages already in the log were drawn before this hook existed
    for (const el of document.querySelectorAll(".chat-message[data-message-id]")) {
        const message = game.messages.get(el.dataset.messageId);
        if (message) onRenderChat(message, el);
    }
    for (const hook of ["createCombat", "updateCombat", "deleteCombat"]) Hooks.on(hook, changed);
    renderHud();
    core.syncPassive();

    Hooks.on("renderActorDirectory", (app, html) => {
        if (!game.user.isGM) return;
        const root = html instanceof HTMLElement ? html : html?.[0];
        const bar = root?.querySelector(".header-actions, .directory-header .action-buttons");
        if (!bar || bar.querySelector("[data-pf2e-tweaks-battle]")) return;
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.pf2eTweaksBattle = "";
        button.innerHTML = `<i class="fa-solid fa-burst"></i> ${core.t("Title")}`;
        button.addEventListener("click", () => BattleApp.open());
        bar.append(button);
    });
    ui.actors?.render();

    const module = game.modules.get(MODULE_ID);
    if (module) module.api = { ...(module.api ?? {}), battle: { open: () => BattleApp.open(), activate: core.activate, end: core.end, trigger: core.triggerNow, triggerOn: core.triggerOn } };
}
