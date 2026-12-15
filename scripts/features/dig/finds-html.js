/** Pure HTML for the Dig Finds manager (no Foundry globals, so it can be tested in a plain browser or Node) */
import { ARTIFACT_TIERS, DOCUMENT_TIERS } from "./data.js";
import { SETS } from "../resonator/data.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const tiersFor = (mode) => (mode === "artifact" ? ARTIFACT_TIERS : mode === "document" ? DOCUMENT_TIERS : []);

function row(f, found, t) {
    const uuid = esc(f.uuid);
    const isFound = found.includes(f.uuid);
    const modes = ["special", "artifact", "document"]
        .map((m) => `<option value="${m}"${f.mode === m ? " selected" : ""}>${esc(t(`Finds.Mode.${m}`))}</option>`).join("");
    const tiers = tiersFor(f.mode)
        .map((x) => `<option value="${x.key}"${f.tier === x.key ? " selected" : ""}>${esc(t(`Tier.${x.key}`))}</option>`).join("");
    const tierCell = f.mode === "special"
        ? `<label class="wm-f-chance">${esc(t("Finds.Chance"))} <input type="number" min="0" max="100" step="0.5" data-field="chance" value="${f.chance}"> %</label>
           <label class="wm-f-once"><input type="checkbox" data-field="once"${f.once ? " checked" : ""}> ${esc(t("Finds.Once"))}</label>`
        : `<label>${esc(t("Finds.Tier"))} <select data-field="tier">${tiers}</select></label>
           ${f.mode === "document" ? `<label>${esc(t("Finds.Points"))} <input type="number" min="0" step="1" data-field="points" value="${f.points}"></label>` : ""}`;
    const foundBadge = f.mode === "special" && f.once
        ? (isFound ? `<span class="wm-f-found">${esc(t("Finds.Found"))} <button type="button" data-action="findsResetFound" data-uuid="${uuid}"><i class="fa-solid fa-rotate-left"></i> ${esc(t("Finds.ResetFound"))}</button></span>` : `<span class="wm-f-notfound">${esc(t("Finds.NotFound"))}</span>`)
        : "";
    const del = f.source === "world" ? `<button type="button" data-action="findsRemove" data-uuid="${uuid}" title="${esc(t("Finds.Remove"))}"><i class="fa-solid fa-trash"></i></button>` : "";
    return `<li class="wm-find${f.enabled ? "" : " disabled"}" data-uuid="${uuid}">
        <label class="wm-f-on" title="${esc(t("Finds.Enabled"))}"><input type="checkbox" data-field="enabled"${f.enabled ? " checked" : ""}></label>
        <img src="${esc(f.img)}" alt="">
        <a class="wm-f-name" data-action="findsOpen" data-uuid="${uuid}">${esc(f.name)}</a>
        <select data-field="mode">${modes}</select>
        <span class="wm-f-opts">${tierCell}</span>
        <span class="wm-f-gp">${f.gp ? `${f.gp} gp` : ""}</span>
        ${foundBadge}${del}
    </li>`;
}

/** One switch per Resonator set: a set that is off never drops components in a dig */
function setBar(disabledSets, t) {
    const chips = SETS.map((s) => {
        const off = disabledSets.includes(s.id);
        return `<button type="button" class="wm-set-chip${off ? " off" : ""}" style="--c:${s.color}" data-action="findsToggleSet" data-set="${esc(s.id)}" aria-pressed="${!off}"><i class="${s.icon}"></i> ${esc(s.name)}</button>`;
    }).join("");
    return `<div class="wm-set-switch"><h3>${esc(t("Finds.Sets"))}</h3><p class="wm-hint">${esc(t("Finds.SetsHint"))}</p><div class="wm-finds-bar">${chips}</div></div>`;
}

export function renderFindsHtml({ finds, found, maxSpecial, disabledSets = [] }, t) {
    const sorted = [...finds].sort((a, b) => a.mode.localeCompare(b.mode) || a.name.localeCompare(b.name));
    const groups = ["special", "artifact", "document"].map((mode) => {
        const rows = sorted.filter((f) => f.mode === mode);
        if (!rows.length) return "";
        return `<h3>${esc(t(`Finds.Group.${mode}`))} <small>(${rows.length})</small></h3><ul class="wm-finds">${rows.map((f) => row(f, found, t)).join("")}</ul>`;
    }).join("");
    return `<div class="wm-finds-app">
        <p class="wm-hint">${esc(t("Finds.Intro", { max: maxSpecial }))}</p>
        ${setBar(disabledSets, t)}
        <div class="wm-drop"><i class="fa-solid fa-download"></i> ${esc(t("Finds.Drop"))}</div>
        <div class="wm-finds-bar">
            <button type="button" data-action="findsPack"><i class="fa-solid fa-book-atlas"></i> ${esc(t("Finds.OpenPack"))}</button>
            <button type="button" data-action="findsFolder"><i class="fa-solid fa-folder-open"></i> ${esc(t("Finds.OpenFolder"))}</button>
            <button type="button" data-action="findsResetAll"><i class="fa-solid fa-rotate-left"></i> ${esc(t("Finds.ResetAll"))}</button>
        </div>
        ${groups || `<p class="wm-empty">${esc(t("Finds.Empty"))}</p>`}
    </div>`;
}
