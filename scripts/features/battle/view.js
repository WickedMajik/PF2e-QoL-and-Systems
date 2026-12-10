/** Battle Effects: pure HTML builders (no Foundry globals). `t(key, data)` is passed in. */
import { BONUS_TYPES, CHECKS, DAMAGE_TYPES, DEGREES, KINDS, MULTS, SELECTORS, TARGETS, VISIBILITY, WHEN, formatConditions } from "./rules.js";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const checkName = (t, def) => t(`Check.${def.check.type}`);

/** One-line rules text: when, who, check and results */
export function summary(def, t, { dc, formula } = {}) {
    if (def.kind === "passive") {
        const parts = def.bonuses.map((b) => `${b.value > 0 ? "+" : ""}${b.value} ${t(`BonusType.${b.type}`)} ${t(`Selector.${b.selector}`)}`);
        if (def.rules) parts.push(t("ExtraRules"));
        return `${t(`Target.${def.target}`)}: ${parts.join(", ") || "-"}`;
    }
    const when = def.every > 1 && def.when !== "manual" ? t("EveryN", { when: t(`When.${def.when}`), n: def.every }) : t(`When.${def.when}`);
    const who = def.random ? t("RandomN", { n: def.random }) : t(`Target.${def.target}`);
    const parts = [when, who];
    if (def.check.type !== "none") parts.push(`${checkName(t, def)}${dc ? ` DC ${dc}` : ""}`);
    if (def.damage) parts.push(`${formula ?? def.damage} ${t(`Damage.${def.damageType}`)}`);
    const degrees = def.check.type === "none" ? ["failure"] : DEGREES;
    for (const d of degrees) {
        const o = def.outcomes[d];
        const extra = [formatConditions(o.conditions), o.persistent && `${o.persistent} ${t("Persistent")}`].filter(Boolean).join(", ");
        if (extra) parts.push(def.check.type === "none" ? extra : `${t(`Degree.${d}`)}: ${extra}`);
    }
    return parts.join(" · ");
}

/* ---------------- chat card ---------------- */

/**
 * card: flags data. view: {isGM, owns(row), showRules, showDamage}
 */
export function cardHtml(card, view, t) {
    const { def } = card;
    const rows = card.rows.filter((r) => view.isGM || view.owns(r) || (!r.npc && !r.secret));
    const open = rows.filter((r) => view.isGM && r.status === "rolled");
    const waitingNpcs = view.isGM && card.rows.some((r) => r.npc && r.status === "pending");
    const damageLine = card.total !== null && (view.isGM || view.showDamage)
        ? `<div class="wm-be-damage"><b>${card.total}</b> ${t(`Damage.${def.damageType}`)} <small>(${esc(card.formula)})</small></div>` : "";
    const rowHtml = (r) => {
        const mine = view.isGM || view.owns(r);
        let state = "";
        let buttons = "";
        if (r.status === "pending") {
            state = `<span class="wm-be-wait">${t("Waiting")}</span>`;
            if (mine) buttons = `<button type="button" data-be="roll" data-row="${r.id}">${t("RollCheck", { check: checkName(t, def) })}</button>`;
        } else if (r.status === "avoided") {
            state = `<span class="wm-be-avoided">${esc(def.avoid.label)}${r.left === null ? "" : ` (${t("Left", { n: r.left })})`}</span>`;
        } else {
            const degree = def.check.type === "none" ? "" : `<span class="wm-be-degree ${r.degree}">${t(`Degree.${r.degree}`)}${r.roll === null ? "" : ` (${r.roll})`}</span>`;
            state = r.status === "applied" ? `${degree} <span class="wm-be-applied">${esc(r.result)}</span>` : degree;
            if (view.isGM && r.status === "rolled") buttons = `<button type="button" data-be="apply" data-row="${r.id}">${t("Apply")}</button>`;
        }
        if (mine && def.avoid.label && (r.status === "pending" || (r.status === "rolled" && def.check.type === "none"))) {
            buttons += `<button type="button" data-be="avoid" data-row="${r.id}"${r.left === 0 ? " disabled" : ""}>${esc(def.avoid.label)}${r.left === null ? "" : ` (${r.left})`}</button>`;
        }
        if (view.isGM && r.status !== "pending" && !(r.status === "rolled" && def.check.type === "none")) {
            buttons += `<button type="button" class="wm-be-reset" data-be="reset" data-row="${r.id}" data-tooltip="${t("ResetRow")}">&#8634;</button>`;
        }
        return `<li><div class="wm-be-who"><img src="${esc(r.img)}" alt=""><span>${esc(r.name)}</span></div><div class="wm-be-state">${state}</div>${buttons ? `<div class="wm-be-buttons">${buttons}</div>` : ""}</li>`;
    };
    return `<div class="wm-be-card">
        <header><img src="${esc(def.img)}" alt=""><h3>${esc(def.name)}</h3></header>
        ${def.description ? `<p class="wm-be-desc">${esc(def.description)}</p>` : ""}
        ${view.showRules ? `<p class="wm-be-rules">${esc(summary(def, t, { dc: card.dc, formula: card.formula }))}</p>` : ""}
        ${damageLine}
        <ul>${rows.map(rowHtml).join("")}</ul>
        ${waitingNpcs || open.length > 1 ? `<footer>${waitingNpcs ? `<button type="button" data-be="rollNpcs">${t("RollNpcs")}</button>` : ""}${open.length > 1 ? `<button type="button" data-be="applyAll">${t("ApplyAll")}</button>` : ""}</footer>` : ""}
    </div>`;
}

/* ---------------- top-of-screen list ---------------- */

/** items: [{key, def, rounds, dc, formula}] already filtered for this user */
export function hudHtml({ items, isGM, open }, t) {
    const list = items.map(({ key, def, rounds, dc, formula }) => `<li>
        <img src="${esc(def.img)}" alt="">
        <div><b>${esc(def.name)}</b>${rounds ? ` <small>${t("RoundsLeft", { n: rounds })}</small>` : ""}${isGM && def.visibility === "hidden" ? ` <small class="wm-be-secret">${t("Visibility.hidden")}</small>` : ""}
        ${def.description ? `<p>${esc(def.description)}</p>` : ""}
        ${isGM || def.visibility === "full" ? `<p class="wm-be-rules">${esc(summary(def, t, { dc, formula }))}</p>` : ""}</div>
        ${isGM && def.kind === "trigger" ? `<button type="button" data-hud="trigger" data-key="${key}">${t("TriggerNow")}</button>` : ""}
    </li>`).join("");
    return `<button type="button" class="wm-be-toggle" data-hud="toggle"><span class="wm-be-grip" data-hud="grip">&#8942;</span> ${t("Title")} <b>${items.length}</b></button>
        ${open ? `<div class="wm-be-pop"><ul>${list || `<li class="wm-be-empty">${t("NoneActive")}</li>`}</ul>${isGM ? `<button type="button" data-hud="manage">${t("Manage")}</button>` : ""}</div>` : ""}`;
}

/* ---------------- GM window ---------------- */

const options = (list, value, label) => list.map((v) => `<option value="${v}"${String(v) === String(value) ? " selected" : ""}>${esc(label(v))}</option>`).join("");

function libraryHtml(library, selected, t) {
    const item = (def) => `<li class="${def.id === selected ? "selected" : ""}">
        <img src="${esc(def.img)}" alt=""><span title="${esc(summary(def, t))}">${esc(def.name)}</span>
        <button type="button" data-action="beActivate" data-id="${def.id}">${t("Activate")}</button>
        <button type="button" data-action="beEdit" data-id="${def.id}" data-tooltip="${def.preset ? t("CopyEdit") : t("Edit")}">${def.preset ? "&#10697;" : "&#9998;"}</button>
    </li>`;
    const custom = library.filter((d) => !d.preset);
    return `<h4>${t("Mine")}</h4><ul>${custom.map(item).join("") || `<li class="wm-be-empty">${t("NoCustom")}</li>`}</ul>
        <button type="button" data-action="beNew">+ ${t("New")}</button>
        <h4>${t("Presets")}</h4><ul>${library.filter((d) => d.preset).map(item).join("")}</ul>`;
}

function activeHtml(items, t) {
    if (!items.length) return `<h4>${t("Active")}</h4><p class="wm-be-empty">${t("ActiveHint")}</p>`;
    return `<h4>${t("Active")}</h4><ul class="wm-be-active">${items.map(({ key, def, rounds, dc, formula, breathUsed }) => `<li>
        <header><img src="${esc(def.img)}" alt=""><b>${esc(def.name)}</b>${rounds ? `<small>${t("RoundsLeft", { n: rounds })}</small>` : ""}</header>
        <p class="wm-be-rules">${esc(summary(def, t, { dc, formula }))}</p>
        <div class="wm-be-buttons">
            ${def.kind === "trigger" ? `<button type="button" data-action="beTrigger" data-key="${key}">${t("TriggerNow")}</button>` : ""}
            ${breathUsed ? `<button type="button" data-action="beRefill" data-key="${key}">${t("Refill", { label: def.avoid.label })}</button>` : ""}
            <button type="button" data-action="beEnd" data-key="${key}">${t("End")}</button>
        </div></li>`).join("")}</ul><button type="button" data-action="beEndAll">${t("EndAll")}</button>`;
}

function editorHtml(def, t) {
    const field = (label, control, cls = "") => `<label class="${cls}"><span>${t(`Field.${label}`)}</span>${control}</label>`;
    const input = (name, value, type = "text", extra = "") => `<input type="${type}" name="${name}" value="${esc(value)}" ${extra}>`;
    const select = (name, list, value, label) => `<select name="${name}">${options(list, value, label)}</select>`;
    const degreeRows = DEGREES.map((d) => {
        const o = def.outcomes[d];
        return `<tr data-degree="${d}"><th><span class="wm-be-dname">${t(`Degree.${d}`)}</span><span class="wm-be-ename">${t("EffectRow")}</span></th>
            <td>${select(`outcomes.${d}.mult`, MULTS, o.mult, (m) => t(`Mult.${String(m).replace(".", "_")}`))}</td>
            <td>${input(`outcomes.${d}.conditions`, formatConditions(o.conditions), "text", `placeholder="sickened 1, prone"`)}</td>
            <td>${input(`outcomes.${d}.persistent`, o.persistent, "text", `placeholder="1d6"`)}</td></tr>`;
    }).join("");
    const bonusRows = Array.from({ length: Math.max(3, def.bonuses.length + 1) }, (_, i) => {
        const b = def.bonuses[i] ?? { selector: "", type: "status", value: "" };
        return `<div class="wm-be-bonus">${input(`bonuses.${i}.value`, b.value, "number", `placeholder="+1"`)}
            ${select(`bonuses.${i}.type`, BONUS_TYPES, b.type, (v) => t(`BonusType.${v}`))}
            ${select(`bonuses.${i}.selector`, ["", ...SELECTORS], b.selector, (v) => (v ? t(`Selector.${v}`) : "-"))}</div>`;
    }).join("");
    return `<form class="wm-be-editor" data-kind="${def.kind}" data-check="${def.check.type}">
        <input type="hidden" name="id" value="${esc(def.id)}">
        <div class="wm-be-grid">
            ${field("name", input("name", def.name), "wide")}
            ${field("img", `<span class="wm-be-pick">${input("img", def.img)}<button type="button" data-action="beImage">&#8230;</button></span>`, "wide")}
            ${field("description", `<textarea name="description" rows="2">${esc(def.description)}</textarea>`, "wide")}
            ${field("kind", select("kind", KINDS, def.kind, (v) => t(`Kind.${v}`)))}
            ${field("visibility", select("visibility", VISIBILITY, def.visibility, (v) => t(`Visibility.${v}`)))}
            ${field("target", select("target", TARGETS, def.target, (v) => t(`Target.${v}`)))}
            ${field("duration", input("duration", def.duration, "number", `min="0"`))}
            ${field("when", select("when", WHEN, def.when, (v) => t(`When.${v}`)), "trigger")}
            ${field("every", input("every", def.every, "number", `min="1"`), "trigger")}
            ${field("random", input("random", def.random, "number", `min="0"`), "trigger")}
            ${field("check", select("check.type", CHECKS, def.check.type, (v) => t(`Check.${v}`)), "trigger")}
            ${field("dc", input("check.dc", def.check.dc, "number", `min="0"`), "trigger checked")}
            ${field("damage", input("damage", def.damage, "text", `placeholder="2d6, 3d8+4, auto"`), "trigger")}
            ${field("damageType", select("damageType", DAMAGE_TYPES, def.damageType, (v) => t(`Damage.${v}`)), "trigger")}
        </div>
        <table class="trigger"><thead><tr><th></th><th>${t("Field.mult")}</th><th>${t("Field.conditions")}</th><th>${t("Field.persistent")}</th></tr></thead><tbody>${degreeRows}</tbody></table>
        <fieldset class="trigger"><legend>${t("AvoidLegend")}</legend><div class="wm-be-grid">
            ${field("avoidLabel", input("avoid.label", def.avoid.label, "text", `placeholder="Hold breath"`))}
            ${field("avoidRounds", input("avoid.rounds", def.avoid.rounds, "number", `min="0"`))}
            ${field("avoidCon", `<input type="checkbox" name="avoid.con"${def.avoid.con ? " checked" : ""}>`)}
        </div></fieldset>
        <fieldset class="passive"><legend>${t("BonusLegend")}</legend>${bonusRows}
            ${field("rules", `<textarea name="rules" rows="3" placeholder='[{"key":"Resistance","type":"fire","value":5}]'>${esc(def.rules)}</textarea>`, "wide")}
        </fieldset>
        <div class="wm-be-buttons">
            <button type="button" data-action="beSave">${t("Save")}</button>
            <button type="button" data-action="beCancel">${t("Cancel")}</button>
            ${def.id ? `<button type="button" data-action="beDelete" data-id="${def.id}">${t("Delete")}</button>` : ""}
        </div>
    </form>`;
}

export function windowHtml({ library, active, editing }, t) {
    return `<div class="wm-be-window">
        <section class="wm-be-library">${libraryHtml(library, editing?.id, t)}</section>
        <section class="wm-be-main">${editing ? editorHtml(editing, t) : activeHtml(active, t)}</section>
    </div>`;
}
