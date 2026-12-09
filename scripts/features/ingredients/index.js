/**
 * Ingredients: a party-wide pool of ingredient batches (1 batch = 1 silver). Gather Ingredients is an Earn Income
 * check that yields batches; crafting can pay its cost in batches instead of coins. The pool also shows as a special
 * resource on every character (sheet resources and PF2e HUD).
 */
import { MODULE_ID } from "../../config.js";
import * as core from "./core.js";

export function registerSettings() {
    const S = core.S;
    game.settings.register(MODULE_ID, S.enabled, {
        name: "PF2E_TWEAKS.Settings.IngredientsEnabled.Name", hint: "PF2E_TWEAKS.Settings.IngredientsEnabled.Hint",
        scope: "world", config: true, type: Boolean, default: true, requiresReload: true,
    });
    game.settings.register(MODULE_ID, S.multiplier, {
        name: "PF2E_TWEAKS.Settings.IngredientsMultiplier.Name", hint: "PF2E_TWEAKS.Settings.IngredientsMultiplier.Hint",
        scope: "world", config: true, type: Number, default: 2, range: { min: 0.5, max: 10, step: 0.5 },
    });
    game.settings.register(MODULE_ID, S.max, {
        name: "PF2E_TWEAKS.Settings.IngredientsMax.Name", hint: "PF2E_TWEAKS.Settings.IngredientsMax.Hint",
        scope: "world", config: true, type: Number, default: 9999, onChange: () => core.syncAll(),
    });
    game.settings.register(MODULE_ID, S.pool, {
        scope: "world", config: false, type: Number, default: 0,
        onChange: () => { core.syncAll(); core.refreshSheets(); },
    });
}

export function ready() {
    if (!game.settings.get(MODULE_ID, core.S.enabled)) return;
    core.registerSocket();
    core.patchRemoveCoins();
    Hooks.on("renderCharacterSheetPF2e", core.onRenderSheet);
    Hooks.on("renderChatMessageHTML", core.onRenderChat);
    Hooks.on("createChatMessage", core.onChatMessage);
    Hooks.on("updateItem", (item) => core.onMirrorEdited(item));
    Hooks.on("createActor", () => core.syncAll());
    core.syncAll();

    const module = game.modules.get(MODULE_ID);
    if (module) module.api = { ...(module.api ?? {}), ingredients: { gather: (actor) => core.gather(actor), pool: core.getPool, give: (actor) => core.giveAction(actor) } };
}
