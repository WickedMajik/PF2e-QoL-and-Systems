import * as core from "./core.js";
import { renderResearchHtml } from "./view.js";

const { ApplicationV2 } = foundry.applications.api;

const escapeText = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]).replace(/\n/g, "<br>");

/** The Research window. Players see revealed topics only; the GM can switch to an editor. */
export class ResearchApp extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
        id: "pf2e-tweaks-research",
        classes: ["pf2e-tweaks-dig", "pf2e-tweaks-research"],
        tag: "div",
        window: { title: "PF2E_TWEAKS.Research.Title", icon: "fa-solid fa-book-open", resizable: true },
        position: { width: 1040, height: 700 },
        actions: {
            rsTab: ResearchApp.#onTab,
            rsToggleMode: ResearchApp.#onToggleMode,
            rsAddTopic: ResearchApp.#onAddTopic,
            rsDelTopic: ResearchApp.#onDelTopic,
            rsMove: ResearchApp.#onMove,
            rsAdd: ResearchApp.#onAdd,
            rsRemove: ResearchApp.#onRemove,
            rsAdjust: ResearchApp.#onAdjust,
            rsReset: ResearchApp.#onReset,
            rsRoll: ResearchApp.#onRoll,
            rsStudy: ResearchApp.#onStudy,
        },
    };

    static instance = null;
    topicId = null;
    actorId = null;
    mode = "play";

    static open() {
        const app = ResearchApp.instance ?? new ResearchApp();
        return app.render({ force: true });
    }

    static refresh() {
        ResearchApp.instance?.render();
    }

    _onFirstRender() {
        ResearchApp.instance = this;
    }

    _onClose() {
        if (ResearchApp.instance === this) ResearchApp.instance = null;
    }

    async _prepareContext() {
        const { full, pub } = core.viewData();
        const researchers = core.researchers();
        if (!researchers.some((r) => r.id === this.actorId)) this.actorId = researchers[0]?.id ?? null;
        const isGM = game.user.isGM;
        const mode = isGM ? this.mode : "play";
        const topicId = this.topicId;
        // enrich long texts (links like @UUID work in descriptions and findings)
        const texts = [];
        for (const tp of Object.values(pub.topics)) {
            texts.push(tp.description);
            for (const c of tp.checks) texts.push(c.description);
            for (const th of tp.thresholds) if (th.unlocked) texts.push(th.text);
        }
        const enricher = foundry.applications?.ux?.TextEditor?.implementation ?? TextEditor;
        const map = new Map();
        for (const text of texts) if (text && !map.has(text)) map.set(text, await enricher.enrichHTML(escapeText(text), {}));
        return {
            isGM, mode, full, pub, topicId, researchers, actorId: this.actorId,
            docs: this.actorId && mode === "play" ? core.documentsFor(this.actorId) : [],
            rich: (text) => map.get(text) ?? escapeText(text),
        };
    }

    async _renderHTML(context) {
        return renderResearchHtml({
            ...context, t: core.t, skillNames: core.skillNames(),
            modFor: (skill) => core.modFor(context.actorId, skill),
        });
    }

    _replaceHTML(result, content) {
        const active = document.activeElement;
        const path = active && content.contains(active) ? active.dataset?.path : null;
        const range = path && "selectionStart" in active ? [active.selectionStart, active.selectionEnd] : null;
        content.innerHTML = result;
        if (path) {
            const again = content.querySelector(`[data-path="${path}"]`);
            if (again) {
                again.focus();
                if (range && "setSelectionRange" in again) try { again.setSelectionRange(...range); } catch (e) { /* number inputs have no selection */ }
            }
        }
    }

    _onRender() {
        const root = this.element;
        for (const el of root.querySelectorAll("[data-path]")) el.addEventListener("change", (event) => this.#onEdit(event));
        root.querySelector("select[data-field=actor]")?.addEventListener("change", (event) => {
            this.actorId = event.currentTarget.value;
            this.render();
        });
    }


    async #onEdit(event) {
        const el = event.currentTarget;
        const topicId = this.#selectedTopicId();
        if (!topicId) return;
        const value = el.type === "checkbox" ? el.checked : el.value;
        await core.send({ type: "set", topicId, path: el.dataset.path, value });
    }

    #selectedTopicId() {
        const { full, pub } = core.viewData();
        const order = this.mode === "edit" && game.user.isGM ? full.order : pub.order;
        return order.includes(this.topicId) ? this.topicId : order[0] ?? null;
    }

    static async #onTab(event, target) {
        this.topicId = target.dataset.topic;
        this.render();
    }

    static async #onToggleMode() {
        this.mode = this.mode === "edit" ? "play" : "edit";
        this.render();
    }

    static async #onAddTopic() {
        const result = await core.send({ type: "topicAdd" });
        if (result?.outcome?.topicId) this.topicId = result.outcome.topicId;
        this.render();
    }

    static async #onDelTopic() {
        const topicId = this.#selectedTopicId();
        if (!topicId) return;
        const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: core.t("Edit.DeleteTopic") }, content: `<p>${core.t("Edit.DeleteConfirm")}</p>` });
        if (ok) await core.send({ type: "topicDelete", topicId });
    }

    static async #onMove(event, target) {
        await core.send({ type: "topicMove", topicId: this.#selectedTopicId(), dir: Number(target.dataset.dir) });
    }

    static async #onAdd(event, target) {
        const topicId = this.#selectedTopicId();
        const { full } = core.viewData();
        const level = full?.topics[topicId]?.level ?? 1;
        await core.send({ type: "add", topicId, list: target.dataset.list, checkIndex: Number(target.dataset.check), dc: dcForLevel(level) });
    }

    static async #onRemove(event, target) {
        await core.send({ type: "remove", topicId: this.#selectedTopicId(), list: target.dataset.list, index: Number(target.dataset.index), checkIndex: Number(target.dataset.check) });
    }

    static async #onAdjust(event, target) {
        await core.send({ type: "rpAdjust", topicId: this.#selectedTopicId(), delta: Number(target.dataset.delta) });
    }

    static async #onReset() {
        const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: core.t("Edit.Reset") }, content: `<p>${core.t("Edit.ResetConfirm")}</p>` });
        if (ok) await core.send({ type: "rpReset", topicId: this.#selectedTopicId() });
    }

    static async #onRoll(event, target) {
        const d = target.dataset;
        target.disabled = true;
        const dc = d.dc !== undefined ? Number(d.dc) : null;
        await core.rollResearch({ actorId: this.actorId, topicId: d.topic, checkId: d.check, skill: d.skill, dc });
        ResearchApp.refresh();
    }

    static async #onStudy(event, target) {
        const select = this.element.querySelector(`select[data-doc-topic="${target.dataset.item}"]`);
        if (!select?.value) return;
        target.disabled = true;
        await core.send({ type: "study", actorId: target.dataset.actor, itemId: target.dataset.item, topicId: select.value });
        ResearchApp.refresh();
    }
}

const DC_BY_LEVEL = [14, 15, 16, 18, 19, 20, 22, 23, 24, 26, 27, 28, 30, 31, 32, 34, 35, 36, 38, 39, 40, 42, 44, 46, 48, 50];
const dcForLevel = (level) => DC_BY_LEVEL[Math.min(25, Math.max(0, Math.round(level)))] ?? 20;
