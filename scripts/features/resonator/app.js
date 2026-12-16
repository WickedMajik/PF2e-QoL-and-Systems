import * as core from "./core.js";
import { COMPONENTS } from "./data.js";
import { UPGRADE_COST } from "./upgrade.js";
import * as brew from "./brew.js";
import { renderDevice } from "./view.js";

const { ApplicationV2 } = foundry.applications.api;
const PREFIX = "pf2e-tweaks-resonator-";

export class ResonatorApp extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
        classes: ["pf2e-tweaks-dig", "wm-resonator"],
        tag: "div",
        window: { title: "PF2E_TWEAKS.Resonator.Title", icon: "fa-solid fa-microchip", resizable: true },
        position: { width: 880, height: 640 },
        actions: {
            resLock: ResonatorApp.#onLock, resUnlock: ResonatorApp.#onUnlock, resAdd: ResonatorApp.#onAdd,
            resSelect: ResonatorApp.#onSelect, resInstall: ResonatorApp.#onInstall, resRemove: ResonatorApp.#onRemove,
            resFeedStart: ResonatorApp.#onFeedStart, resFeedConfirm: ResonatorApp.#onFeedConfirm, resFeedCancel: ResonatorApp.#onFeedCancel, resBrew: ResonatorApp.#onBrew,
        },
    };

    #actorId;
    #selected = null;
    #gm = { cid: COMPONENTS[0].id, rank: 1 };
    #gmOpen = false;
    #feed = null; // { target, chosen: [] } while the player picks spares to feed into a component

    constructor({ actorId, ...options }) {
        super({ ...options, id: `${PREFIX}${actorId}` });
        this.#actorId = actorId;
    }

    static open(actor) {
        return (foundry.applications.instances.get(`${PREFIX}${actor.id}`) ?? new ResonatorApp({ actorId: actor.id })).render({ force: true });
    }

    static refreshFor(actor) {
        foundry.applications.instances.get(`${PREFIX}${actor?.id}`)?.render();
    }

    /** The party's list changed: redraw every open Resonator */
    static refreshAll() {
        for (const [id, app] of foundry.applications.instances) if (id.startsWith(PREFIX)) app.render();
    }

    get #actor() { return game.actors.get(this.#actorId); }

    async _renderHTML() {
        const actor = this.#actor;
        const device = core.findDevice(actor);
        if (!device) return `<section class="wm-dev"><p class="wm-dev-hint">${core.t("NoDevice")}</p></section>`;
        const unlocked = core.isUnlocked(device);
        const slots = core.slotted(device);
        const pool = core.getPool();
        const equipped = core.equippedComponents(actor);
        // a component this character wears is shown as its socket, so it can be removed from there
        if (this.#selected?.kind === "worn") {
            const own = Object.values(slots).find((c) => c?.id === this.#selected.id);
            if (own) this.#selected = { kind: "slot", slot: own.slot };
            else if (!equipped.some((e) => e.comp.id === this.#selected.id)) this.#selected = null;
        }
        // forget a feed in progress when its component is gone or its tier changed under it
        if (this.#feed && !pool.some((c) => c.id === this.#feed.target && c.rank === this.#feed.rank)) this.#feed = null;
        // forget a selection that no longer exists
        if (this.#selected?.kind === "pool" && !pool.some((c) => c.id === this.#selected.id)) this.#selected = null;
        if (this.#selected?.kind === "slot" && !slots[this.#selected.slot]) this.#selected = null;
        return renderDevice({
            actorName: actor.name, level: actor.level ?? 1,
            canEdit: game.user.isGM || (actor.isOwner && unlocked), unlocked, isGM: game.user.isGM, isOwner: actor.isOwner,
            pool, slots, equipped, selected: this.#selected, feed: this.#feed, brewsLeft: brew.brewsLeft(actor), canFeed: game.user.isGM || actor.isOwner, gm: this.#gm, t: core.t,
        });
    }

    _replaceHTML(result, content) {
        // keep the scroll position of the lists across a refresh
        const SCROLLERS = [".wm-bay-list", ".wm-dev-main"];
        const scroll = SCROLLERS.map((sel) => content.querySelector(sel)?.scrollTop ?? 0);
        content.innerHTML = result;
        SCROLLERS.forEach((sel, i) => { const el = content.querySelector(sel); if (el) el.scrollTop = scroll[i]; });
        const root = content.querySelector(".wm-dev");
        if (!root) return;
        const gm = root.querySelector(".wm-res-gm");
        if (gm) {
            gm.open = this.#gmOpen;
            gm.addEventListener("toggle", () => { this.#gmOpen = gm.open; });
        }
        root.querySelectorAll("select[data-gm]").forEach((el) => el.addEventListener("change", () => {
            this.#gm[el.dataset.gm] = el.dataset.gm === "rank" ? Number(el.value) : el.value;
        }));

        // Drag and drop: components from the list onto a matching socket; plugs out of a socket back to the list
        const clear = () => root.querySelectorAll(".valid, .over").forEach((n) => n.classList.remove("valid", "over"));
        root.addEventListener("dragstart", (ev) => {
            const tile = ev.target.closest?.("[data-comp]");
            const plug = ev.target.closest?.("[data-from]");
            if (!tile && !plug) return;
            const payload = tile ? { comp: tile.dataset.comp } : { from: plug.dataset.from };
            ev.dataTransfer.setData("text/plain", JSON.stringify(payload));
            ev.dataTransfer.effectAllowed = "move";
            if (tile) {
                const c = core.getPool().find((x) => x.id === payload.comp);
                root.querySelector(`.wm-socket[data-slot="${c?.slot}"]`)?.classList.add("valid");
            } else root.querySelector(".wm-dev-bay")?.classList.add("valid");
        });
        root.addEventListener("dragend", clear);
        root.addEventListener("dragover", (ev) => {
            const zone = ev.target.closest?.("[data-drop]");
            if (zone?.classList.contains("valid")) { ev.preventDefault(); zone.classList.add("over"); }
        });
        root.addEventListener("dragleave", (ev) => ev.target.closest?.("[data-drop]")?.classList.remove("over"));
        root.addEventListener("drop", async (ev) => {
            const zone = ev.target.closest?.("[data-drop]");
            clear();
            if (!zone) return;
            let payload;
            try { payload = JSON.parse(ev.dataTransfer.getData("text/plain")); } catch { return; }
            ev.preventDefault();
            if (payload.comp && zone.dataset.drop !== "bay") await this.#install(zone.dataset.drop, payload.comp);
            else if (payload.from && zone.dataset.drop === "bay") await this.#remove(payload.from);
        });
    }

    get #canEdit() {
        const actor = this.#actor;
        const device = core.findDevice(actor);
        return !!device && (game.user.isGM || (actor.isOwner && core.isUnlocked(device)));
    }

    async #install(slot, componentId) {
        if (!this.#canEdit) return ui.notifications.warn(core.t("Refused"));
        this.#selected = null;
        await core.request({ type: "install", actorId: this.#actorId, slot, componentId });
        this.render();
    }

    async #remove(slot) {
        if (!this.#canEdit) return ui.notifications.warn(core.t("Refused"));
        this.#selected = null;
        await core.request({ type: "eject", actorId: this.#actorId, slot });
        this.render();
    }

    static #onSelect(event, target) {
        const { kind, id } = target.dataset;
        if (this.#feed) { // choosing spares: a click on a same-tier component toggles it, anything else is ignored
            const comp = core.getPool().find((c) => c.id === id);
            const goal = core.getPool().find((c) => c.id === this.#feed.target);
            if (kind !== "pool" || !comp || !goal || comp.id === goal.id || comp.rank !== goal.rank) return;
            const chosen = this.#feed.chosen;
            if (chosen.includes(id)) chosen.splice(chosen.indexOf(id), 1);
            else if (chosen.length < UPGRADE_COST) chosen.push(id);
            return this.render();
        }
        this.#selected = kind === "slot" ? { kind, slot: id } : { kind, id };
        this.render();
    }

    static async #onInstall(event, target) {
        const comp = core.getPool().find((c) => c.id === target.dataset.comp);
        if (comp) await this.#install(comp.slot, comp.id);
    }

    static #onFeedStart(event, target) {
        const comp = core.getPool().find((c) => c.id === target.dataset.comp);
        if (!comp) return;
        this.#selected = { kind: "pool", id: comp.id };
        this.#feed = { target: comp.id, rank: comp.rank, chosen: [] };
        this.render();
    }

    static async #onFeedConfirm() {
        const feed = this.#feed;
        if (!feed || feed.chosen.length !== UPGRADE_COST) return;
        this.#feed = null;
        await core.request({ type: "upgrade", actorId: this.#actorId, targetId: feed.target, spareIds: feed.chosen });
        this.render();
    }

    static #onFeedCancel() { this.#feed = null; this.render(); }

    static async #onBrew() { await brew.brew(this.#actor); this.render(); }

    static async #onRemove(event, target) { await this.#remove(target.dataset.slot); }
    static async #onLock() { await core.setUnlocked(this.#actor, false); this.render(); }
    static async #onUnlock() { await core.setUnlocked(this.#actor, true); this.render(); }
    static async #onAdd() {
        await core.request({ type: "give", ...this.#gm });
    }
}
