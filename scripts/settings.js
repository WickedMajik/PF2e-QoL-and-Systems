import { MODULE_ID } from "./config.js";
import { renderMenuHtml, shortName } from "./settings-view.js";

const { ApplicationV2 } = foundry.applications.api;

/**
 * Settings layout. The on/off switch of every feature stays on the main module settings page; the numbers of a
 * feature live in its own sub-menu. The stored keys do not change, so existing worlds keep every value.
 * `locks` greys a field while another checkbox is in a given state.
 */
export const GROUPS = {
    dig: {
        icon: "fa-solid fa-trowel",
        sections: [
            { id: "Odds", keys: ["digArtifactWeight", "digDocumentWeight", "digComponentWeight", "digMaxSpecial"] },
            { id: "Rolls", keys: ["digFocusBonus"] },
            { id: "Computer", keys: ["digSound"] },
        ],
    },
    skull: {
        icon: "fa-solid fa-skull",
        sections: [
            { id: "Spins", keys: ["slotLimitShared", "slotPartySpins", "slotSpinsPerDay", "slotLuckyEvery"] },
            { id: "Computer", keys: ["slotSound", "slotVolume"] },
        ],
        locks: { slotSpinsPerDay: { by: "slotLimitShared", when: true }, slotPartySpins: { by: "slotLimitShared", when: false } },
    },
    crafting: {
        icon: "fa-solid fa-flask",
        sections: [
            { id: "Ingredients", keys: ["ingredientsMultiplier", "ingredientsMax"] },
            { id: "Alchemy", keys: ["alchemyGather"] },
        ],
    },
};

const fullKey = (key) => `${MODULE_ID}.${key}`;
const loc = (path) => game.i18n.localize(`PF2E_TWEAKS.SettingsMenu.${path}`);

function describe(key) {
    const def = game.settings.settings.get(fullKey(key));
    if (!def) return null;
    const range = def.range;
    const kind = def.type === Boolean ? "checkbox" : range ? "range" : "number";
    const world = def.scope === "world";
    return {
        key, kind, def,
        label: shortName(game.i18n.localize(def.name)),
        hint: def.hint ? game.i18n.localize(def.hint) : "",
        min: range?.min, max: range?.max, step: range?.step,
        disabled: world && !game.user.isGM,
        scopeNote: world ? "" : loc("ThisComputer"),
    };
}

class SettingsMenu extends ApplicationV2 {
    static GROUP = "";

    static DEFAULT_OPTIONS = {
        tag: "form",
        classes: ["pf2e-tweaks-settings"],
        window: { resizable: true, contentClasses: ["standard-form"] },
        position: { width: 560, height: "auto" },
        form: { handler: SettingsMenu.#onSubmit, closeOnSubmit: true },
        actions: { settingsReset: SettingsMenu.#onReset },
    };

    get title() { return loc(`${this.constructor.GROUP}.Title`); }

    async _renderHTML() {
        const group = GROUPS[this.constructor.GROUP];
        const sections = group.sections.map((s) => ({
            title: loc(`${this.constructor.GROUP}.Sections.${s.id}`),
            rows: s.keys.map(describe).filter(Boolean).map((r) => ({ ...r, value: game.settings.get(MODULE_ID, r.key) })),
        }));
        return renderMenuHtml({
            intro: game.user.isGM ? "" : loc("PlayerNote"),
            sections, saveLabel: loc("Save"), resetLabel: loc("Reset"),
        });
    }

    _replaceHTML(result, content) {
        content.innerHTML = result;
    }

    _onRender() {
        const form = this.element;
        const locks = GROUPS[this.constructor.GROUP].locks ?? {};
        const apply = () => {
            for (const [key, rule] of Object.entries(locks)) {
                const by = form.elements[rule.by];
                const field = form.elements[key];
                if (!by || !field) continue;
                const locked = !!by.checked === rule.when;
                field.disabled = locked || field.dataset.noGm === "1";
                field.closest(".form-group")?.classList.toggle("disabled", field.disabled);
            }
        };
        for (const el of form.querySelectorAll('input[type="range"]')) {
            el.addEventListener("input", () => { const o = el.parentElement.querySelector(".range-value"); if (o) o.textContent = el.value; });
        }
        for (const rule of new Set(Object.values(locks).map((r) => r.by))) form.elements[rule]?.addEventListener("change", apply);
        // fields the player may not change stay disabled whatever the locks say
        for (const el of form.querySelectorAll("input[disabled]")) el.dataset.noGm = "1";
        apply();
    }

    static async #onSubmit(event, form) {
        const group = GROUPS[this.constructor.GROUP];
        for (const key of group.sections.flatMap((s) => s.keys)) {
            const el = form.elements[key];
            const def = game.settings.settings.get(fullKey(key));
            if (!el || !def || el.dataset.noGm === "1") continue;
            const value = el.type === "checkbox" ? el.checked : Number(el.value);
            if (typeof value === "number" && Number.isNaN(value)) continue;
            if (value !== game.settings.get(MODULE_ID, key)) await game.settings.set(MODULE_ID, key, value);
        }
        ui.notifications.info(loc("Saved"));
    }

    /** Puts the default values in the form; nothing is stored until Save is pressed */
    static #onReset() {
        const form = this.element;
        for (const key of GROUPS[this.constructor.GROUP].sections.flatMap((s) => s.keys)) {
            const el = form.elements[key];
            const def = game.settings.settings.get(fullKey(key));
            if (!el || !def || el.dataset.noGm === "1") continue;
            if (el.type === "checkbox") el.checked = !!def.default;
            else el.value = def.default;
            el.dispatchEvent(new Event("input", { bubbles: true }));
            el.dispatchEvent(new Event("change", { bubbles: true }));
        }
    }
}

const menuClass = (id) => class extends SettingsMenu { static GROUP = id; };

/** Call from `init`, after every feature registered its settings */
export function registerSettingsMenus() {
    for (const [id, group] of Object.entries(GROUPS)) {
        for (const key of group.sections.flatMap((s) => s.keys)) {
            const def = game.settings.settings.get(fullKey(key));
            if (def) def.config = false; // moved into the sub-menu; the value stays where it was
            else console.warn(`PF2e Tweaks | settings menu "${id}": unknown setting ${key}`);
        }
        game.settings.registerMenu(MODULE_ID, `menu-${id}`, {
            name: loc(`${id}.Title`),
            label: loc(`${id}.Label`),
            hint: loc(`${id}.Hint`),
            icon: group.icon,
            type: menuClass(id),
            restricted: false,
        });
    }
}
