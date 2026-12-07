import * as core from "./core.js";
import * as cacheGen from "./cache-gen.js";

const { ApplicationV2 } = foundry.applications.api;
const esc = (text) => String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** The window where a player opens one cache: pick a type, a base and the mods, then the item is created */
export class CacheApp extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
        classes: ["pf2e-tweaks-dig", "wm-cache-window"],
        tag: "div",
        window: { title: "PF2E_TWEAKS.Dig.Cache.WindowTitle", icon: "fa-solid fa-box-open", resizable: true },
        position: { width: 560, height: "auto" },
        actions: {
            cacheCategory: CacheApp.#onCategory,
            cacheBase: CacheApp.#onBase,
            cacheMod: CacheApp.#onMod,
            cacheConfirm: CacheApp.#onConfirm,
        },
    };

    #actorId;
    #cacheId;
    #choice = { category: null, base: null, mods: [] };
    #busy = false;

    constructor({ actorId, cacheId, ...options }) {
        super({ ...options, id: `pf2e-tweaks-cache-${cacheId}` });
        this.#actorId = actorId;
        this.#cacheId = cacheId;
    }

    static open(actorId, cacheId) {
        const id = `pf2e-tweaks-cache-${cacheId}`;
        const existing = foundry.applications.instances.get(id);
        return (existing ?? new CacheApp({ actorId, cacheId })).render({ force: true });
    }

    get #cache() {
        return core.getState().results?.caches?.[this.#actorId]?.find((c) => c.id === this.#cacheId) ?? null;
    }

    async _prepareContext() {
        const cache = this.#cache;
        const state = core.getState();
        if (!cache || cache.opened) return { cache: null };
        const offers = await cacheGen.getOffers(cache, state.level, { category: this.#choice.category });
        // a single offer needs no choice
        if (offers.category && offers.bases.length === 1) this.#choice.base = offers.bases[0].uuid;
        if (offers.mods.length === offers.picks) this.#choice.mods = offers.mods.map((m) => m.id);
        return { cache, offers, choice: this.#choice, actor: game.actors.get(this.#actorId) };
    }

    async _renderHTML(context) {
        const t = core.t;
        if (!context.cache) return `<section class="wm-dig-body"><p class="wm-dig-note">${t("Cache.Gone")}</p></section>`;
        const { cache, offers, choice } = context;
        const tier = (k) => esc(t(`Cache.Tier.${k}`));
        const radio = (active, action, value, inner, extra = "") => `<button type="button" class="wm-choice${active ? " active" : ""}" data-action="${action}" data-value="${esc(value)}"${extra}>${inner}</button>`;
        const categories = offers.categories.map((c) => radio(choice.category === c, "cacheCategory", c, esc(t(`Cache.Category.${c}`)))).join("");
        const bases = !offers.category ? "" : `<h4>${t("Cache.PickBase")}</h4><div class="wm-choices">${offers.bases.map((b) => radio(choice.base === b.uuid, "cacheBase", b.uuid, `<img src="${esc(b.img)}" alt=""><span>${esc(b.name)}</span>`)).join("")}</div>`;
        const mods = !offers.category ? "" : `<h4>${t(offers.picks > 1 ? "Cache.PickMods" : "Cache.PickMod", { n: offers.picks })}</h4><div class="wm-choices wm-mods-list">${offers.mods.map((m) => radio(choice.mods.includes(m.id), "cacheMod", m.id, `<b>${esc(m.name)}</b><small>${esc(m.text)}</small>`)).join("")}</div>`;
        const ready = offers.category && choice.base && choice.mods.length === offers.picks;
        return `<section class="wm-dig-body">
            <div class="wm-cache-head tier-${cache.tier}"><i class="fa-solid fa-box-open"></i> <b>${tier(cache.tier)} ${esc(t(`Cache.Kind.${cache.kind}`))}</b> · ${esc(context.actor?.name ?? "")}</div>
            <h4>${t("Cache.PickCategory")}</h4><div class="wm-choices">${categories}</div>
            ${bases}${mods}
            <div class="wm-actions"><button type="button" data-action="cacheConfirm"${ready && !this.#busy ? "" : " disabled"}><i class="fa-solid fa-gem"></i> ${t("Cache.Open")}</button></div>
        </section>`;
    }

    _replaceHTML(result, content) {
        content.innerHTML = result;
    }

    /** Close by itself once the cache has been opened */
    async render(...args) {
        if (this.#cache?.opened && this.rendered) return this.close();
        return super.render(...args);
    }

    static #onCategory(event, target) {
        if (this.#choice.category !== target.dataset.value) this.#choice = { category: target.dataset.value, base: null, mods: [] };
        this.render();
    }

    static #onBase(event, target) {
        this.#choice.base = target.dataset.value;
        this.render();
    }

    static async #onMod(event, target) {
        const offers = await cacheGen.getOffers(this.#cache, core.getState().level, { category: this.#choice.category });
        const id = target.dataset.value;
        const mods = this.#choice.mods.includes(id) ? this.#choice.mods.filter((m) => m !== id) : [...this.#choice.mods, id];
        this.#choice.mods = mods.slice(-offers.picks);
        this.render();
    }

    static async #onConfirm() {
        if (this.#busy) return;
        this.#busy = true;
        this.render();
        await core.send({ type: "openCache", actorId: this.#actorId, cacheId: this.#cacheId, choices: { category: this.#choice.category, base: this.#choice.base, mods: this.#choice.mods } });
        this.close();
    }
}
