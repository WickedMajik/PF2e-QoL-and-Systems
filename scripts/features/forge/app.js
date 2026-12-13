import * as core from "./core.js";
import { CATEGORIES, METALS, slotsFor } from "./data.js";
import { fits, gradesFor, slotLimit, validate } from "./rules.js";
import { forgeHtml } from "./view.js";

const { ApplicationV2 } = foundry.applications.api;
const PREFIX = "pf2e-tweaks-forge-";

export class ForgeApp extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
        classes: ["pf2e-tweaks-forge"],
        tag: "div",
        window: { title: "PF2E_TWEAKS.Forge.Title", icon: "fa-solid fa-hammer", resizable: true },
        position: { width: 940, height: 660 },
        actions: {
            fgMold: ForgeApp.#onMold, fgSlot: ForgeApp.#onSlot, fgClear: ForgeApp.#onClear,
            fgPart: ForgeApp.#onPart, fgForge: ForgeApp.#onForge,
        },
    };

    #actorId;
    #choice = { moldId: "sword", category: null, metal: "steel", grade: null, selection: {}, name: "", free: false };
    #slot = "head";

    constructor({ actorId, ...options }) {
        super({ ...options, id: `${PREFIX}${actorId}` });
        this.#actorId = actorId;
    }

    static open(actor) {
        return (foundry.applications.instances.get(`${PREFIX}${actor.id}`) ?? new ForgeApp({ actorId: actor.id })).render({ force: true });
    }

    static refreshFor(actor) {
        foundry.applications.instances.get(`${PREFIX}${actor?.id}`)?.render();
    }

    static refreshAll() {
        for (const [id, app] of foundry.applications.instances) if (id.startsWith(PREFIX)) app.render();
    }

    get #actor() { return game.actors.get(this.#actorId); }

    async _renderHTML() {
        const actor = this.#actor;
        const choice = this.#choice;
        const molds = core.allMolds();
        if (!molds.some((m) => m.id === choice.moldId)) Object.assign(choice, { moldId: molds[0].id, category: null, selection: {} });
        const level = actor.level ?? 1;
        const grades = Object.fromEntries(Object.keys(METALS).map((id) => [id, gradesFor(id, level)]));
        if (METALS[choice.metal].special) {
            if (!grades[choice.metal].includes(choice.grade)) choice.grade = grades[choice.metal][0] ?? null;
            if (!choice.grade) choice.metal = "steel";
        }
        const free = choice.free && game.user.isGM;
        const owned = core.ownedComponents(actor);
        // a component that is no longer carried leaves its slot
        if (!free) for (const [slot, id] of Object.entries(choice.selection)) if (!owned.has(id)) delete choice.selection[slot];
        const p = core.plan(actor, choice);
        const slotIds = slotsFor(p.mold.family);
        if (!slotIds.includes(this.#slot)) this.#slot = slotIds[0];

        const known = new Map(core.allComponents().map((c) => [c.id, c]));
        for (const [id, entry] of owned) known.set(id, entry.def);
        const options = [...known.values()]
            .filter((part) => fits(part, p.mold.family, this.#slot) && (free || owned.has(part.id)))
            .map((part) => {
                const trial = validate(p.mold, { ...p.chosen, [this.#slot]: part }, p.rank, p.level);
                return {
                    part, quantity: owned.get(part.id)?.quantity ?? 0, text: core.effectText(part),
                    selected: p.chosen[this.#slot]?.id === part.id,
                    reason: trial.errors.length ? core.errorText(trial.errors[0]) : "",
                };
            })
            .sort((a, b) => !!a.reason - !!b.reason || a.part.name.localeCompare(b.part.name));

        const errors = p.result.errors.map(core.errorText);
        const missing = free ? [] : core.missing(actor, p);
        // the character's attack proficiency with each kind, so nobody forges a weapon they cannot use well by accident
        const ranks = ["untrained", "trained", "expert", "master", "legendary"];
        const proficiency = Object.fromEntries(CATEGORIES.map((c) => [c, core.t(`Rank.${ranks[actor.system?.proficiencies?.attacks?.[c]?.rank ?? 0]}`)]));
        return forgeHtml({
            proficiency,
            molds, mold: p.mold, metal: choice.metal, grade: choice.grade, grades, result: p.result, price: p.price, level: p.level, dc: p.dc,
            slots: slotIds.map((id) => ({ id, part: p.chosen[id] ?? null })), activeSlot: this.#slot,
            used: Object.keys(p.chosen).filter((slot) => slot !== "enchant").length, max: slotLimit(p.rank), options, errors, missing,
            name: choice.name, defaultName: core.defaultName(p.mold, choice.metal), isGM: game.user.isGM, free: choice.free,
            chunksHave: core.chunkCount(actor, choice.metal), coinsText: core.coinText(p.price.copper), coinsHave: core.coinText(core.copperOf(actor)),
            canForge: actor.isOwner && !errors.length && !missing.length,
        }, core.t, core.esc);
    }

    _replaceHTML(result, content) {
        const scroll = content.querySelector(".wm-fg-parts")?.scrollTop ?? 0;
        content.innerHTML = result;
        const parts = content.querySelector(".wm-fg-parts");
        if (parts) parts.scrollTop = scroll;
        content.querySelectorAll("[data-field]").forEach((el) => el.addEventListener("change", () => {
            const field = el.dataset.field;
            this.#choice[field] = field === "free" ? el.checked : el.value;
            if (field !== "name") this.render();
        }));
    }

    static #onMold(event, target) {
        Object.assign(this.#choice, { moldId: target.dataset.id, category: null, selection: {} });
        this.render();
    }

    static #onSlot(event, target) { this.#slot = target.dataset.slot; this.render(); }

    static #onClear(event, target) { delete this.#choice.selection[target.dataset.slot]; this.render(); }

    static #onPart(event, target) {
        const id = target.dataset.id;
        if (this.#choice.selection[this.#slot] === id) delete this.#choice.selection[this.#slot];
        else this.#choice.selection[this.#slot] = id;
        this.render();
    }

    static async #onForge() {
        const made = await core.forge(this.#actor, this.#choice);
        if (made) Object.assign(this.#choice, { selection: {}, name: "" });
        this.render();
    }
}
