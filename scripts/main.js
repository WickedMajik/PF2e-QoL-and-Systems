import * as splitSlot from "./features/split-slot.js";
import * as dig from "./features/dig/index.js";
import * as research from "./features/research/index.js";
import * as resonator from "./features/resonator/index.js";
import * as ingredients from "./features/ingredients/index.js";
import * as battle from "./features/battle/index.js";
import * as forge from "./features/forge/index.js";
import * as alchemy from "./features/alchemy/index.js";
import { registerSettingsMenus } from "./settings.js";

/**
 * Every feature is a module with optional `registerSettings()` (init) and `ready()` (ready) functions.
 * To add a new feature: create a file in scripts/features, export those functions and add it to this list.
 */
const FEATURES = [splitSlot, dig, research, resonator, ingredients, battle, forge, alchemy];

Hooks.once("init", () => {
    if (game.system.id !== "pf2e") return;
    for (const feature of FEATURES) feature.registerSettings?.();
    registerSettingsMenus(); // groups the numbers of each feature into sub-menus
});

Hooks.once("ready", () => {
    if (game.system.id !== "pf2e") return;
    for (const feature of FEATURES) {
        try {
            feature.ready?.();
        } catch (error) {
            console.error("PF2e Tweaks | feature failed to start", error);
        }
    }
});
