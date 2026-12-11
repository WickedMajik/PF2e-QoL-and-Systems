import * as core from "./slot-core.js";
import { renderSlotHtml } from "./slot-view.js";
import { SPIN_MS, resultKind } from "./slot-rules.js";
import { startSpinSound } from "./slot-sound.js";

const { ApplicationV2 } = foundry.applications.api;
const FX_MS = 2600; // how long the celebration lasts

/** The Gilded Skull window: everybody sees the same spin, each client plays it from the moment it hears of it */
export class SlotApp extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
        id: "pf2e-tweaks-slot",
        classes: ["pf2e-tweaks-slot"],
        tag: "div",
        window: { title: "PF2E_TWEAKS.Slot.Title", icon: "fa-solid fa-skull", resizable: true },
        position: { width: 620, height: "auto" },
        actions: {
            slotSelect: SlotApp.#onSelect,
            slotSpin: SlotApp.#onSpin,
            slotToggleOpen: SlotApp.#onToggleOpen,
            slotSell: SlotApp.#onSell,
            slotSellAll: SlotApp.#onSellAll,
            slotExchange: SlotApp.#onExchange,
            slotPanel: SlotApp.#onPanel,
            slotNewDay: SlotApp.#onNewDay,
            slotSound: SlotApp.#onSound,
            slotToggleItems: SlotApp.#onToggleItems,
            slotGive: SlotApp.#onGive,
            slotRemovePrize: SlotApp.#onRemovePrize,
            slotRemoveFromPrize: SlotApp.#onRemoveFromPrize,
        },
    };

    static instance = null;

    static open() {
        const app = SlotApp.instance ?? new SlotApp();
        return app.render({ force: true });
    }

    static refresh() {
        SlotApp.instance?.render();
    }

    #selected = null;
    #showItems = false;
    #panel = null; // "legend" or "shop"
    #seen = core.getState().spin?.id ?? null; // a spin made before the window opened is not replayed
    #startedAt = 0;
    #timer = null;
    #stopSound = () => {};

    async _renderHTML() {
        const state = core.getState();
        const spin = state.spin;
        if (spin && spin.id !== this.#seen) {
            this.#seen = spin.id;
            this.#startedAt = Date.now();
            this.#stopSound();
            this.#stopSound = startSpinSound({ result: resultKind(spin), boosted: spin.boosted }, core.volume());
            clearTimeout(this.#timer);
            this.#timer = setTimeout(() => this.render(), SPIN_MS + 50);
        }
        const elapsed = Date.now() - this.#startedAt;
        const players = core.partyMembers().map((a) => ({ id: a.id, name: a.name, mine: a.isOwner }));
        const mine = players.filter((p) => p.mine);
        if (!mine.some((p) => p.id === this.#selected)) {
            this.#selected = (mine.find((p) => p.id === game.user.character?.id) ?? mine[0])?.id ?? null;
        }
        return renderSlotHtml({
            isGM: game.user.isGM, state, turning: !!spin && elapsed < SPIN_MS, elapsed, players,
            selected: this.#selected, perDay: core.perDay(), partySpins: core.partySpins(), soundOn: core.soundOn(),
            fx: !!spin && elapsed >= SPIN_MS && elapsed < SPIN_MS + FX_MS, luckyEvery: core.luckyEvery(), panel: this.#panel,
            artifacts: this.#panel === "shop" ? core.artifacts() : [], prizes: game.user.isGM ? core.getPrizes() : [], reelPrizes: core.reelPrizeList(),
            showItems: this.#showItems, resultText: spin ? core.resultText(spin) : "", t: core.t,
        });
    }

    _replaceHTML(result, content) {
        // a redraw (somebody else spinning) must not throw the open legend or shop back to the top
        const lists = [".wm-panel-body", ".wm-slot-items ul"];
        const scroll = lists.map((selector) => content.querySelector(selector)?.scrollTop ?? 0);
        content.innerHTML = result;
        lists.forEach((selector, i) => {
            const list = content.querySelector(selector);
            if (list) list.scrollTop = scroll[i];
        });
    }

    _onFirstRender() {
        SlotApp.instance = this;
    }

    _onRender() {
        this.#bindHorns();
        const prizeOf = (element) => element.closest("[data-id]")?.dataset.id;
        const onChange = (selector, apply) => {
            for (const input of this.element.querySelectorAll(selector)) input.addEventListener("change", () => apply(prizeOf(input), input));
        };
        onChange("input[data-once]", (id, input) => core.setPrizeOnce(id, input.checked));
        onChange("input[data-title]", (id, input) => core.setPrizeTitle(id, input.value));
        onChange("input[data-reel]", (id, input) => core.setPrizeReel(id, input.checked));
        onChange("input[data-hidden]", (id, input) => core.setPrizeHidden(id, input.checked));
        onChange("input[data-chance]", (id, input) => core.setPrizeChance(id, input.value));
        onChange("select[data-preset]", (id, input) => input.value && core.setPrizeChance(id, input.value));
        onChange("input[data-qty]", (id, input) => core.setItemQty(id, input.dataset.qty, input.value));

        // the big box makes a new prize, dropping onto a prize adds to its bundle
        for (const zone of this.element.querySelectorAll(".wm-slot-drop, .wm-prize")) {
            zone.addEventListener("dragover", (event) => event.preventDefault());
            zone.addEventListener("drop", async (event) => {
                event.preventDefault();
                const TE = foundry.applications.ux?.TextEditor?.implementation ?? TextEditor;
                const data = TE.getDragEventData(event);
                if (data?.type === "Item" && data.uuid) await core.addItem(data.uuid, zone.dataset.id ?? null);
            });
        }
    }

    _onClose() {
        clearTimeout(this.#timer);
        this.#stopSound();
        if (SlotApp.instance === this) SlotApp.instance = null;
    }

    static #onSelect(event, target) {
        this.#selected = target.dataset.actor;
        this.render();
    }

    static async #onSpin(event, target) {
        target.disabled = true;
        await this.#requestSpin();
    }

    async #requestSpin() {
        if (!this.#selected) return;
        await core.request({ action: "spin", actorId: this.#selected });
        setTimeout(() => this.rendered && this.render(), 1500); // brings the button back if the spin was refused
    }

    /** Dragging a horn down spins the eyes; let go early and it springs back */
    #bindHorns() {
        const svg = this.element.querySelector("svg.wm-skull.can");
        if (!svg) return;
        for (const horn of svg.querySelectorAll(".wm-horn")) {
            const sign = horn.classList.contains("l") ? -1 : 1;
            let from = null;
            const angleOf = (event) => {
                const scale = svg.getBoundingClientRect().width / 600 || 1;
                return Math.max(0, Math.min(34, ((event.clientY - from) / scale) * 0.22));
            };
            horn.addEventListener("pointerdown", (event) => {
                from = event.clientY;
                horn.classList.remove("back");
                horn.classList.add("dragging");
                horn.setPointerCapture(event.pointerId);
            });
            horn.addEventListener("pointermove", (event) => {
                if (from === null) return;
                horn.style.transform = `rotate(${sign * angleOf(event)}deg)`;
            });
            const end = (event) => {
                if (from === null) return;
                const pulled = angleOf(event) >= 22;
                from = null;
                horn.classList.remove("dragging");
                if (pulled) this.#requestSpin(); // the horn stays down until the window redraws with the spin
                else {
                    horn.classList.add("back");
                    horn.style.transform = "";
                }
            };
            horn.addEventListener("pointerup", end);
            horn.addEventListener("pointercancel", end);
        }
    }

    static async #onToggleOpen() {
        await core.setOpen(!core.getState().open);
    }

    static #onToggleItems() {
        this.#showItems = !this.#showItems;
        this.render();
    }

    static #onPanel(event, target) {
        this.#panel = target.dataset.panel || null;
        this.render();
    }

    static async #confirm(content) {
        return foundry.applications.api.DialogV2.confirm({ window: { title: core.t("Title") }, content: `<p>${foundry.utils.escapeHTML(content)}</p>` });
    }

    static async #onSell(event, target) {
        const artifact = core.artifacts().find((a) => a.id === target.dataset.id);
        if (artifact && await SlotApp.#confirm(core.t("Shop.Confirm", { name: artifact.name, n: artifact.value }))) {
            await core.request({ action: "sell", itemId: artifact.id });
        }
    }

    static async #onSellAll() {
        const total = core.artifacts().reduce((s, a) => s + a.value * a.quantity, 0);
        if (total && await SlotApp.#confirm(core.t("Shop.ConfirmAll", { n: total }))) await core.request({ action: "sellAll" });
    }

    static async #onExchange() {
        const amount = Number(this.element.querySelector("input[data-amount]")?.value);
        if (!Number.isInteger(amount) || amount < 1) return ui.notifications.warn(core.t("Errors.BadAmount"));
        if (await SlotApp.#confirm(core.t("Shop.ExchangeConfirm", { n: amount }))) await core.request({ action: "exchange", amount });
    }

    static async #onSound() {
        await core.toggleSound();
        if (!core.soundOn()) this.#stopSound();
    }

    static async #onNewDay() {
        await core.startNewDay();
    }

    static async #onGive() {
        const amount = Math.round(Number(this.element.querySelector("input[data-give]")?.value));
        if (game.user.isGM && Number.isFinite(amount) && amount) await core.grantTokens(amount);
    }

    static async #onRemovePrize(event, target) {
        await core.removePrize(target.dataset.id);
    }

    static async #onRemoveFromPrize(event, target) {
        await core.removeFromPrize(target.dataset.id, target.dataset.item);
    }
}
