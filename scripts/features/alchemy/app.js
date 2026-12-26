import * as core from "./core.js";
import { ingredient } from "./data.js";
import { compute, slotLimit, tierFor } from "./rules.js";
import { alchemyHtml, liquidOf } from "./view.js";

const { ApplicationV2 } = foundry.applications.api;
const PREFIX = "pf2e-tweaks-alchemy-";

/** The alchemist's lab: pick a base from the shelves, add modifiers, brew */
export class AlchemyApp extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
        classes: ["pf2e-tweaks-alchemy"],
        tag: "div",
        window: { title: "PF2E_TWEAKS.Alchemy.Title", icon: "fa-solid fa-flask", resizable: true },
        position: { width: 980, height: 680 },
        actions: { alPick: AlchemyApp.#onPick, alRemove: AlchemyApp.#onRemove, alBrew: AlchemyApp.#onBrew },
    };

    #actorId;
    #choice = { base: null, mods: [], name: "", free: false };

    constructor({ actorId, ...options }) {
        super({ ...options, id: `${PREFIX}${actorId}` });
        this.#actorId = actorId;
    }

    static open(actor) {
        return (foundry.applications.instances.get(`${PREFIX}${actor.id}`) ?? new AlchemyApp({ actorId: actor.id })).render({ force: true });
    }

    static refreshFor(actor) {
        foundry.applications.instances.get(`${PREFIX}${actor?.id}`)?.render();
    }

    get #actor() { return game.actors.get(this.#actorId); }

    async _renderHTML() {
        const actor = this.#actor;
        const choice = this.#choice;
        const free = choice.free && game.user.isGM;
        const level = actor.level ?? 1;
        // what can be picked: what the character carries, or for a GM brewing for free every ingredient of the top tier
        const owned = core.ownedIngredients(actor);
        const shelf = new Map();
        if (free) for (const def of core.allDefs()) shelf.set(core.keyOf(def.id, Math.max(1, tierFor(level))), { def, tier: Math.max(1, tierFor(level)), quantity: null });
        else for (const [key, entry] of owned) shelf.set(key, { def: entry.def, tier: entry.tier, quantity: entry.quantity });
        // what is no longer carried leaves the table
        if (!free) {
            if (choice.base && !owned.has(choice.base)) choice.base = null;
            choice.mods = choice.mods.filter((key) => owned.has(key));
        }
        const p = core.plan(actor, choice);
        const rank = p.rank;
        const base = choice.base ? { def: p.baseDef, name: core.nameOf(p.baseDef, p.tier) } : null;
        const mods = choice.mods.map((key) => ({ key, def: ingredient(key.split(":")[0]), name: core.nameOf(ingredient(key.split(":")[0]), Number(key.split(":")[1])) }));

        const options = [...shelf.entries()].map(([key, s]) => {
            const selected = key === choice.base || choice.mods.includes(key);
            let reason = "";
            if (!selected) {
                const trial = s.def.role === "base"
                    ? compute(s.def, p.modDefs, { tier: s.tier, rank, level })
                    : compute(p.baseDef, [...p.modDefs, s.def], { tier: p.tier, rank, level });
                // with no base yet, any modifier can wait on the table; its own fit is judged once a base is there
                if (s.def.role === "base" || p.baseDef) reason = trial.errors[0] ? core.errorText(trial.errors[0]) : "";
                if (s.def.role === "modifier" && !reason && choice.mods.length >= slotLimit(rank)) reason = core.t("Error.Slots", { max: slotLimit(rank) });
            }
            return { key, def: s.def, tier: s.tier, quantity: s.quantity, name: core.nameOf(s.def, s.tier), text: core.effectText(s.def), selected, reason };
        }).sort((a, b) => !!a.reason - !!b.reason || a.def.name.localeCompare(b.def.name) || a.tier - b.tier);

        const errors = p.result.errors.map(core.errorText);
        const missing = free ? [] : core.missing(actor, p);
        return alchemyHtml({
            shelf: options, base, mods, slotMax: slotLimit(rank), result: p.result, dc: p.dc, color: liquidOf(p.result),
            name: choice.name, defaultName: p.baseDef ? core.defaultName(p) : core.t("Title"), isGM: game.user.isGM, free: choice.free,
            errors: choice.base ? errors : [], missing: choice.base ? missing : [],
            canBrew: actor.isOwner && !!choice.base && !errors.length && !missing.length,
        }, core.t, core.esc);
    }

    _replaceHTML(result, content) {
        const scroll = content.querySelector(".wm-al-shelves")?.scrollTop ?? 0;
        content.innerHTML = result;
        const shelves = content.querySelector(".wm-al-shelves");
        if (shelves) shelves.scrollTop = scroll;
        content.querySelectorAll("[data-field]").forEach((el) => el.addEventListener("change", () => {
            const field = el.dataset.field;
            this.#choice[field] = field === "free" ? el.checked : el.value;
            if (field !== "name") this.render();
        }));
    }

    static #onPick(event, target) {
        const key = target.dataset.key;
        const def = ingredient(key.split(":")[0]);
        const c = this.#choice;
        if (def.role === "base") {
            c.base = c.base === key ? null : key;
            // modifiers that do not suit the new base are put back on the shelf
            c.mods = c.base ? c.mods.filter((m) => ingredient(m.split(":")[0]).for.includes(def.kind)) : c.mods;
        } else if (c.mods.includes(key)) c.mods = c.mods.filter((m) => m !== key);
        else c.mods = [...c.mods, key];
        this.render();
    }

    static #onRemove(event, target) {
        const slot = target.dataset.slot;
        if (slot === "base") this.#choice.base = null;
        else this.#choice.mods.splice(Number(slot), 1);
        this.render();
    }

    static async #onBrew() {
        const made = await core.brew(this.#actor, this.#choice);
        if (made) Object.assign(this.#choice, { base: null, mods: [], name: "" });
        this.render();
    }
}
