import * as core from "./core.js";
import { tally } from "./rules.js";
import { ingredient } from "./data.js";
import { gmHtml, matches } from "./gm-view.js";

const { ApplicationV2 } = foundry.applications.api;

/** GM window: reward ingredients to characters or the party, exactly or at random */
export class AlchemyGMApp extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
        id: "pf2e-tweaks-alchemy-gm",
        classes: ["pf2e-tweaks-alchemy"],
        tag: "div",
        window: { title: "PF2E_TWEAKS.Alchemy.GMTitle", icon: "fa-solid fa-seedling", resizable: true },
        position: { width: 700, height: 640 },
        actions: { almGive: AlchemyGMApp.#onGive, almRandom: AlchemyGMApp.#onRandom },
    };

    #state = { target: null, tier: 1, amount: 1, randomCategory: "mineral" };
    #filter = { text: "", category: "" };

    static open() {
        if (!game.user.isGM) return;
        return (foundry.applications.instances.get("pf2e-tweaks-alchemy-gm") ?? new AlchemyGMApp()).render({ force: true });
    }

    #targets() {
        const list = game.actors.filter((a) => a.type === "character" && a.hasPlayerOwner);
        const rest = game.actors.filter((a) => a.type === "character" && !a.hasPlayerOwner);
        return [...list, ...(game.actors.party ? [game.actors.party] : []), ...rest];
    }

    async _renderHTML() {
        const targets = this.#targets();
        if (!targets.some((a) => a.id === this.#state.target)) this.#state.target = targets[0]?.id ?? null;
        return gmHtml({
            ...this.#state, targets, filter: this.#filter,
            ingredients: core.allDefs().map((def) => ({ def, text: core.effectText(def), search: `${def.name} ${def.tags.join(" ")} ${core.effectText(def)} ${def.category}`.toLowerCase() }))
                .sort((a, b) => a.def.category.localeCompare(b.def.category) || a.def.name.localeCompare(b.def.name)),
        }, core.t, core.esc);
    }

    _replaceHTML(result, content) {
        content.innerHTML = result;
        const root = content.querySelector(".wm-alm");
        // filtering only hides rows, so the search box keeps its cursor
        const apply = () => {
            const rows = [...root.querySelectorAll(".wm-alm-row")];
            let shown = 0;
            for (const row of rows) {
                row.hidden = !matches({ category: row.dataset.category, search: row.dataset.search }, this.#filter);
                if (!row.hidden) shown++;
            }
            root.querySelector(".wm-alm-count").textContent = `${shown} / ${rows.length}`;
        };
        root.querySelectorAll("[data-filter]").forEach((el) => el.addEventListener("input", () => { this.#filter[el.dataset.filter] = el.value; apply(); }));
        root.querySelectorAll("[data-field]").forEach((el) => el.addEventListener("change", () => {
            const field = el.dataset.field;
            this.#state[field] = field === "tier" || field === "amount" ? Math.max(1, Math.round(Number(el.value) || 1)) : el.value;
        }));
        root.querySelectorAll("form").forEach((f) => f.addEventListener("submit", (e) => e.preventDefault()));
        apply();
    }

    get #actor() { return game.actors.get(this.#state.target); }

    static async #onGive(event, target) {
        const actor = this.#actor;
        if (actor) await core.giveIngredient(actor, target.dataset.id, this.#state.tier, this.#state.amount);
    }

    /** Random ingredients of one category at the chosen tier, as many as the amount */
    static async #onRandom() {
        const actor = this.#actor;
        if (!actor) return;
        const pool = core.allDefs().filter((d) => d.category === this.#state.randomCategory);
        const picks = Array.from({ length: this.#state.amount }, () => ({ id: pool[Math.floor(Math.random() * pool.length)].id, tier: this.#state.tier }));
        for (const p of tally(picks)) await core.giveIngredient(actor, p.id, p.tier, p.count, { quiet: true });
        const list = tally(picks).map((p) => `${p.count} × ${core.nameOf(ingredient(p.id), p.tier)}`).join(", ");
        ui.notifications.info(core.t("GivenRandom", { name: actor.name, list }));
    }
}
