import { MODULE_ID } from "../../config.js";
import * as core from "./core.js";
import { renderDigHtml } from "./view.js";
import { LOCATION_KEYS } from "./data.js";
import { dcFor } from "./loot.js";
import { levelDC } from "./loot.js";
import { FindsApp } from "./finds-app.js";
import { CacheApp } from "./cache-app.js";
import { unopenedCaches } from "./state.js";

const { ApplicationV2 } = foundry.applications.api;

/** The shared Dig window. Everything is drawn from the shared state, so GM and players always see the same thing. */
export class DigApp extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
        id: "pf2e-tweaks-dig",
        classes: ["pf2e-tweaks-dig"],
        tag: "div",
        window: { title: "PF2E_TWEAKS.Dig.Title", icon: "fa-solid fa-trowel", resizable: true },
        position: { width: 900, height: "auto" },
        actions: {
            digStart: DigApp.#onStart,
            digRoll: DigApp.#onRoll,
            digSkip: DigApp.#onSkip,
            digReset: DigApp.#onReset,
            digRevealAll: DigApp.#onRevealAll,
            digReveal: DigApp.#onReveal,
            digPityReset: DigApp.#onPityReset,
            digResolve: DigApp.#onResolve,
            digReroll: DigApp.#onResolve,
            digAccept: DigApp.#onAccept,
            digCancel: DigApp.#onCancel,
            digNew: DigApp.#onClose,
            digManage: DigApp.#onManage,
            digOpenCache: DigApp.#onOpenCache,
        },
    };

    /** The open window, if any */
    static instance = null;

    async _prepareContext() {
        const state = core.getState();
        return {
            state,
            view: {
                isGM: game.user.isGM,
                stage: !this.#stageSeen.has(state.digId),
                t: core.t,
                actors: core.viewActors(state),
                pity: core.getPity(),
                tokenMode: core.tokenMode(),
                defaults: { level: core.defaultLevel(), baseDc: levelDC(core.defaultLevel()), location: "" },
            },
        };
    }

    async _renderHTML(context) {
        return renderDigHtml(context.state, context.view);
    }

    _replaceHTML(result, content) {
        content.innerHTML = result;
    }

    _onFirstRender() {
        DigApp.instance = this;
    }

    _onRender() {
        const root = this.element;
        this.#clearTimers();
        this.#popFresh(root);
        this.#setupCards(root);
        for (const input of root.querySelectorAll("input[data-pity]")) input.addEventListener("change", () => this.#onPity(root));
        for (const select of root.querySelectorAll("select[data-field]")) select.addEventListener("change", (event) => this.#onField(event));
        // Level changes the suggested DC in the start form
        const level = root.querySelector("input[name=level]");
        const dc = root.querySelector("input[name=baseDc]");
        level?.addEventListener("change", () => { if (dc) dc.value = levelDC(Number(level.value)); });
    }

    _onClose() {
        this.#clearTimers();
        if (DigApp.instance === this) DigApp.instance = null;
    }

    /* ---------- gacha reveal ---------- */

    #timers = [];
    #seenRolls = new Set();

    #clearTimers() {
        for (const id of this.#timers) clearTimeout(id);
        this.#timers = [];
    }

    #later(ms, fn) {
        this.#timers.push(setTimeout(fn, ms));
    }

    #stageSeen = new Set(); // digs whose "Digging…" intro already played on this client
    #shownOpen = new Map(); // digId -> indices already shown face-up on this client

    /** A roll that just came in gets a short pop */
    #popFresh(root) {
        const digId = core.getState().digId;
        if (this.#seenRolls.digId !== digId) { this.#seenRolls = new Set(); this.#seenRolls.digId = digId; }
        for (const row of root.querySelectorAll(".wm-row.rolled[data-actor]")) {
            const key = row.dataset.actor;
            if (this.#seenRolls.has(key)) continue;
            this.#seenRolls.add(key);
            row.classList.add("fresh");
        }
    }

    #sound(name) {
        try {
            if (!game.settings.get(MODULE_ID, "digSound")) return;
            foundry.audio.AudioHelper.play({ src: name, volume: 0.3, autoplay: true, loop: false }, false);
        } catch (e) { /* sounds are optional */ }
    }

    /** Cards are opened for everybody at once: a click is sent to the GM, and every client flips what is newly open */
    #setupCards(root) {
        const state = core.getState();
        const digId = state.digId;
        const cards = [...root.querySelectorAll(".wm-card")];
        if (!cards.length || state.phase !== "revealed") return;
        const shown = this.#shownOpen.get(digId) ?? new Set(state.opened ?? []);
        const fresh = cards.filter((c) => c.classList.contains("flipped") && !shown.has(Number(c.dataset.index)));
        // play the flip for cards that were just opened (by anyone)
        fresh.forEach((card, i) => {
            card.classList.remove("flipped");
            void card.offsetWidth;
            this.#later(80 + i * 220, () => {
                card.classList.add("flipped");
                const rank = Number(card.dataset.rank);
                if (rank >= 3) {
                    this.#burst(root, card, rank);
                    this.#sound("sounds/notify.wav");
                }
            });
        });
        this.#shownOpen.set(digId, new Set(state.opened ?? []));
        if (root.querySelector(".wm-stage")) {
            this.#stageSeen.add(digId);
            this.#later(1300, () => root.querySelector(".wm-stage")?.classList.add("done"));
        }
        for (const card of cards) {
            if (card.classList.contains("flipped")) continue;
            const open = () => core.send({ type: "open", index: Number(card.dataset.index) });
            card.tabIndex = 0;
            card.addEventListener("click", open);
            card.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
        }
    }

    /** Flash and sparks around a good card */
    #burst(root, card, rank) {
        const results = root.querySelector(".wm-results");
        if (!results) return;
        const flash = document.createElement("div");
        flash.className = `wm-flash rank-${card.className.match(/rank-(\w+)/)?.[1] ?? "epic"}`;
        results.append(flash);
        setTimeout(() => flash.remove(), 1200);
        const count = rank >= 4 ? 28 : 14;
        for (let i = 0; i < count; i++) {
            const spark = document.createElement("i");
            spark.className = "wm-spark";
            const angle = Math.random() * Math.PI * 2;
            const dist = 50 + Math.random() * 90;
            spark.style.cssText = `left:${card.offsetLeft + card.offsetWidth / 2}px;top:${card.offsetTop + card.offsetHeight / 2}px;--dx:${Math.cos(angle) * dist}px;--dy:${Math.sin(angle) * dist}px;animation-delay:${Math.random() * 0.15}s`;
            card.parentElement.append(spark);
            setTimeout(() => spark.remove(), 1400);
        }
    }

    /** Redraw if open */
    static refresh() {
        DigApp.instance?.render();
    }

    /** Open (or bring to front) */
    static open() {
        const app = DigApp.instance ?? new DigApp();
        return app.render({ force: true });
    }

    #participant(target) {
        return core.getState().participants[target.dataset.actor];
    }

    /** A dropdown changed: store the choice in the shared state */
    #onField(event) {
        const el = event.currentTarget;
        const field = el.dataset.field;
        const actorId = el.dataset.actor;
        if (field === "skill") {
            const option = el.selectedOptions[0];
            core.send({ type: "choose", actorId, skill: el.value, skillLabel: option?.dataset.label ?? "" });
        } else if (field === "focus") {
            core.send({ type: "choose", actorId, focus: el.value });
        }
    }

    static async #onStart() {
        const root = this.element;
        const read = (name) => root.querySelector(`[name="${name}"]`)?.value;
        const mods = {};
        for (const key of LOCATION_KEYS) {
            const value = Number(read(`mod-${key}`));
            if (Number.isFinite(value) && value >= 0) mods[key] = value;
        }
        await core.startDig({ level: Number(read("level")), baseDc: Number(read("baseDc")), location: read("location") ?? "", mods });
    }

    static async #onRoll(event, target) {
        const p = this.#participant(target);
        if (!p?.skill) return;
        const state = core.getState();
        const dc = dcFor(state, p);
        target.disabled = true;
        const result = await core.rollSkill(p.id, p.skill, dc);
        if (!result) {
            target.disabled = false;
            return;
        }
        await core.send({ type: "roll", actorId: p.id, total: result.total, degree: result.degree, dc, skill: p.skill, skillLabel: result.label, rank: result.rank });
    }

    static async #onSkip(event, target) {
        await core.send({ type: "skip", actorId: target.dataset.actor });
    }

    static async #onReset(event, target) {
        await core.send({ type: "reset", actorId: target.dataset.actor });
    }

    async #onPity(root) {
        const read = (k) => Number(root.querySelector(`input[data-pity="${k}"]`)?.value);
        await core.setPity({ value: read("value"), max: read("max") });
    }

    static async #onRevealAll() {
        await core.send({ type: "openAll" });
    }

    static async #onReveal() {
        if (game.user.isGM) await core.reveal();
    }

    static async #onPityReset() {
        await core.resetPity();
        DigApp.refresh();
    }

    static async #onResolve() {
        if (game.user.isGM) await core.resolve();
    }

    static async #onAccept() {
        if (game.user.isGM) await core.accept();
    }

    static async #onCancel() {
        await core.send({ type: "cancel" });
    }

    static async #onClose() {
        const unopened = unopenedCaches(core.getState());
        if (unopened) {
            const ok = await foundry.applications.api.DialogV2.confirm({
                window: { title: core.t("Cache.ConfirmTitle") },
                content: `<p>${core.t("Cache.ConfirmClose", { n: unopened })}</p>`,
            });
            if (!ok) return;
        }
        await core.send({ type: "close" });
    }

    static async #onOpenCache(event, target) {
        CacheApp.open(target.dataset.actor, target.dataset.cache);
    }

    static async #onManage() {
        if (game.user.isGM) FindsApp.open();
    }
}
