/** Battle Effects: pure HTML builders (no Foundry globals). `t(key, data)` is passed in. */
import { ACTION_WHEN, AVOID_RESULTS, BONUS_TYPES, CHECKS, CONDITIONS, DAMAGE_TYPES, DEGREES, KINDS, MAX_AVOIDS, MULTS, SELECTORS, TARGETS, VALUED, VISIBILITY, WHEN, entryLabel, formatConditions, titleCase } from "./rules.js";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const checkName = (t, type) => t(`Check.${type}`);

/** A link that opens the condition or effect and can be dragged onto a token or sheet */
export const linkHtml = (e) => (e.uuid
    ? `<a class="content-link" draggable="true" data-link data-uuid="${esc(e.uuid)}" data-type="Item" data-tooltip="${esc(entryLabel(e))}">${e.img ? `<img src="${esc(e.img)}" alt="">` : ""}${esc(entryLabel(e))}</a>`
    : `<span>${esc(entryLabel(e))}</span>`);

const avoidText = (a, t, dc) => [
    a.label,
    a.actions ? t("Actions", { n: a.actions }) : "",
    a.check !== "none" ? `${checkName(t, a.check)}${dc ? ` DC ${dc}` : ""}` : "",
].filter(Boolean).join(", ");

function headParts(def, t, { dc, formula } = {}) {
    if (def.kind === "passive") {
        const parts = def.bonuses.map((b) => `${b.value > 0 ? "+" : ""}${b.value} ${t(`BonusType.${b.type}`)} ${t(`Selector.${b.selector}`)}`);
        if (def.rules) parts.push(t("ExtraRules"));
        return [`${t(`Target.${def.target}`)}: ${parts.join(", ") || "-"}`];
    }
    // a custom trigger is described in the GM's own words
    let when = def.when === "manual" && def.triggerText ? def.triggerText : t(`When.${def.when}`);
    if (def.every > 1 && def.when !== "manual") when = t("EveryN", { when, n: def.every });
    if (def.actionTrait && ACTION_WHEN.includes(def.when)) when += ` (${def.actionTrait})`;
    const parts = [when, def.random ? t("RandomN", { n: def.random }) : t(`Target.${def.target}`)];
    if (def.onlyTraits.length) parts.push(t("Only", { list: def.onlyTraits.join(", ") }));
    if (def.exceptTraits.length) parts.push(t("Except", { list: def.exceptTraits.join(", ") }));
    if (def.skipAirborne) parts.push(t("NotAirborne"));
    if (def.check.type !== "none") parts.push(`${checkName(t, def.check.type)}${dc ? ` DC ${dc}` : ""}`);
    if (def.damage) parts.push(`${formula ?? def.damage} ${t(`Damage.${def.damageType}`)}`);
    return parts;
}

/** [degree label, entries, persistent] for every result that does more than damage */
const results = (def, t) => (def.kind === "passive" ? [] : (def.check.type === "none" ? ["failure"] : DEGREES)
    .map((d) => ({ label: def.check.type === "none" ? "" : t(`Degree.${d}`), ...def.outcomes[d] }))
    .filter((o) => o.conditions.length || o.persistent));

/** One-line rules text without links (tooltips) */
export function summary(def, t, opts) {
    const parts = headParts(def, t, opts);
    for (const o of results(def, t)) {
        const extra = [formatConditions(o.conditions), o.persistent && `${o.persistent} ${t("Persistent")}`].filter(Boolean).join(", ");
        parts.push(o.label ? `${o.label}: ${extra}` : extra);
    }
    if (def.kind === "passive" && def.grants.length) parts.push(formatConditions(def.grants));
    return parts.join(" · ");
}

/** The same rules with linked conditions and effects */
export function rulesHtml(def, t, opts) {
    const lines = [`<div>${esc(headParts(def, t, opts).join(" · "))}</div>`];
    for (const o of results(def, t)) {
        const extra = [...o.conditions.map(linkHtml), o.persistent ? esc(`${o.persistent} ${t("Persistent")}`) : ""].filter(Boolean).join(" ");
        lines.push(`<div>${o.label ? `<b>${o.label}:</b> ` : ""}${extra}</div>`);
    }
    if (def.kind === "passive" && def.grants.length) lines.push(`<div>${def.grants.map(linkHtml).join(" ")}</div>`);
    if (def.kind === "trigger") for (const a of def.avoids) lines.push(`<div><i>${esc(avoidText(a, t))}</i></div>`);
    return `<div class="wm-be-rules">${lines.join("")}</div>`;
}

/* ---------------- chat card ---------------- */

/**
 * card: flags data. view: {isGM, owns(row), hero(row), showRules, showDamage}
 */
export function cardHtml(card, view, t) {
    const { def } = card;
    const auto = def.check.type === "none";
    const rows = card.rows.filter((r) => view.isGM || view.owns(r) || (!r.npc && !r.secret));
    const open = rows.filter((r) => view.isGM && r.status === "rolled");
    const waitingNpcs = view.isGM && card.rows.some((r) => r.npc && r.status === "pending");
    const damageLine = card.total !== null && (view.isGM || view.showDamage)
        ? `<div class="wm-be-damage"><b>${card.total}</b> ${t(`Damage.${def.damageType}`)} <small>(${esc(card.formula)})</small></div>` : "";
    const button = (action, row, label, extra = "") => `<button type="button" data-be="${action}" data-row="${row}"${extra}>${label}</button>`;
    const rowHtml = (r) => {
        const mine = view.isGM || view.owns(r);
        const waiting = r.status === "pending" || (r.status === "rolled" && auto);
        let state = "";
        let buttons = "";
        let small = "";
        if (r.status === "pending") {
            state = `<span class="wm-be-wait">${t("Waiting")}</span>`;
            if (mine) buttons = button("roll", r.id, t("RollCheck", { check: checkName(t, def.check.type) }));
        } else if (r.status === "avoided") {
            state = `<span class="wm-be-avoided">${esc(r.avoidedBy ?? "")}${r.roll === null ? "" : ` (${r.roll})`}${r.immune ? ` · ${t("Safe")}` : ""}</span>`;
        } else {
            const degree = auto ? "" : `<span class="wm-be-degree ${r.degree}"${r.die ? ` data-tooltip="d20: ${r.die}"` : ""}>${t(`Degree.${r.degree}`)}${r.roll === null ? "" : ` (${r.roll})`}</span>`;
            state = r.status === "applied" ? `${degree} <span class="wm-be-applied">${esc(r.result)}</span>` : degree;
            if (view.isGM && r.status === "rolled") buttons = button("apply", r.id, t("Apply"));
            if (!auto && r.status === "rolled") {
                if (view.hero?.(r)) buttons += button("hero", r.id, t("HeroReroll"));
                if (view.isGM) small += button("up", r.id, "&#9650;", ` class="wm-be-small" data-tooltip="${t("Better")}"`) + button("down", r.id, "&#9660;", ` class="wm-be-small" data-tooltip="${t("Worse")}"`);
            }
        }
        if (mine && waiting) {
            def.avoids.forEach((a, i) => {
                const left = r.lefts?.[i] ?? null;
                const off = left === 0 || r.tried?.includes(i);
                buttons += button("avoid", r.id, `${esc(avoidText(a, t, view.isGM || def.visibility === "full" ? card.avoidDcs?.[i] : 0))}${left === null ? "" : ` (${left})`}`, ` data-option="${i}"${off ? " disabled" : ""}`);
            });
        }
        if (view.isGM && r.status !== "pending" && !(r.status === "rolled" && auto)) small += button("reset", r.id, "&#8634;", ` class="wm-be-small" data-tooltip="${t("ResetRow")}"`);
        return `<li><div class="wm-be-who"><img src="${esc(r.img)}" alt=""><span>${esc(r.name)}</span></div><div class="wm-be-state">${state}${r.hero ? ` <i class="fa-solid fa-circle-h" data-tooltip="${t("HeroUsed")}"></i>` : ""}</div>${buttons || small ? `<div class="wm-be-buttons">${buttons}${small}</div>` : ""}</li>`;
    };
    return `<div class="wm-be-card">
        <header><img src="${esc(def.img)}" alt=""><h3>${esc(def.name)}</h3></header>
        ${def.description ? `<div class="wm-be-desc">${esc(def.description)}</div>` : ""}
        ${view.showRules ? rulesHtml(def, t, { dc: card.dc, formula: card.formula }) : ""}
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
        ${def.description ? `<div class="wm-be-desc">${esc(def.description)}</div>` : ""}
        ${isGM || def.visibility === "full" ? rulesHtml(def, t, { dc, formula }) : ""}</div>
        ${isGM && def.kind === "trigger" ? `<span class="wm-be-hudbtns"><button type="button" data-hud="trigger" data-key="${key}">${t("TriggerNow")}</button><button type="button" data-hud="triggerOn" data-key="${key}">${t("TriggerOn")}</button></span>` : ""}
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
    return `<h4>${t("Active")}</h4><ul class="wm-be-active">${items.map(({ key, def, rounds, dc, formula, used, immune }) => `<li>
        <header><img src="${esc(def.img)}" alt=""><b>${esc(def.name)}</b>${rounds ? `<small>${t("RoundsLeft", { n: rounds })}</small>` : ""}</header>
        ${rulesHtml(def, t, { dc, formula })}
        <div class="wm-be-buttons">
            ${def.kind === "trigger" ? `<button type="button" data-action="beTrigger" data-key="${key}">${t("TriggerNow")}</button><button type="button" data-action="beTriggerOn" data-key="${key}">${t("TriggerOn")}</button>` : ""}
            ${used || immune ? `<button type="button" data-action="beRefill" data-key="${key}">${t("Refill", { n: immune })}</button>` : ""}
            <button type="button" data-action="beEnd" data-key="${key}">${t("End")}</button>
        </div></li>`).join("")}</ul><button type="button" data-action="beEndAll">${t("EndAll")}</button>`;
}

export const chipHtml = (e, t) => `<span class="wm-be-chip" data-entry="${esc(JSON.stringify(e))}">${e.img ? `<img src="${esc(e.img)}" alt="">` : ""}<span>${esc(e.name || titleCase(e.slug))}</span>${e.value ? `<input type="number" min="1" max="9" value="${e.value}" data-chip-value>` : ""}<a data-chip-remove data-tooltip="${t("Remove")}">&times;</a></span>`;

/** A list of conditions and effects: drag items onto it or pick a condition. The hidden input holds the value. */
const dropZone = (name, list, t) => `<div class="wm-be-drop" data-tooltip="${t("DropHint")}">
    <input type="hidden" name="${name}" value="${esc(JSON.stringify(list))}">
    <div class="wm-be-chips">${list.map((e) => chipHtml(e, t)).join("")}</div>
    <select data-add-condition><option value="">+ ${t("AddCondition")}</option>${CONDITIONS.map((c) => `<option value="${c}">${titleCase(c)}${VALUED.has(c) ? " #" : ""}</option>`).join("")}</select>
</div>`;

function editorHtml(def, t) {
    const field = (label, control, cls = "") => `<label class="${cls}"><span>${t(`Field.${label}`)}</span>${control}</label>`;
    const input = (name, value, type = "text", extra = "") => `<input type="${type}" name="${name}" value="${esc(value)}" ${extra}>`;
    const select = (name, list, value, label) => `<select name="${name}">${options(list, value, label)}</select>`;
    const degreeRows = DEGREES.map((d) => {
        const o = def.outcomes[d];
        return `<tr data-degree="${d}"><th><span class="wm-be-dname">${t(`Degree.${d}`)}</span><span class="wm-be-ename">${t("EffectRow")}</span></th>
            <td>${select(`outcomes.${d}.mult`, MULTS, o.mult, (m) => t(`Mult.${String(m).replace(".", "_")}`))}</td>
            <td>${dropZone(`outcomes.${d}.conditions`, o.conditions, t)}</td>
            <td>${input(`outcomes.${d}.persistent`, o.persistent, "text", `placeholder="1d6"`)}</td></tr>`;
    }).join("");
    const bonusRows = Array.from({ length: Math.max(3, def.bonuses.length + 1) }, (_, i) => {
        const b = def.bonuses[i] ?? { selector: "", type: "status", value: "" };
        return `<div class="wm-be-bonus">${input(`bonuses.${i}.value`, b.value, "number", `placeholder="+1"`)}
            ${select(`bonuses.${i}.type`, BONUS_TYPES, b.type, (v) => t(`BonusType.${v}`))}
            ${select(`bonuses.${i}.selector`, ["", ...SELECTORS], b.selector, (v) => (v ? t(`Selector.${v}`) : "-"))}</div>`;
    }).join("");
    const avoidRows = Array.from({ length: MAX_AVOIDS }, (_, i) => {
        const a = def.avoids[i] ?? { label: "", actions: 0, check: "none", dc: 0, rounds: 0, con: false, result: "avoid" };
        const p = `avoids.${i}`;
        return `<div class="wm-be-grid wm-be-avoid">
            ${field("avoidLabel", input(`${p}.label`, a.label, "text", `placeholder="${["Hold breath", "Grab a ledge", "Put on a mask"][i]}"`), "wide")}
            ${field("avoidCheck", select(`${p}.check`, CHECKS, a.check, (v) => t(`Check.${v}`)))}
            ${field("dc", input(`${p}.dc`, a.dc, "number", `min="0"`))}
            ${field("avoidResult", select(`${p}.result`, AVOID_RESULTS, a.result, (v) => t(`AvoidResult.${v}`)))}
            ${field("avoidActions", input(`${p}.actions`, a.actions, "number", `min="0" max="3"`))}
            ${field("avoidRounds", input(`${p}.rounds`, a.rounds, "number", `min="0"`))}
            ${field("avoidCon", `<input type="checkbox" name="${p}.con"${a.con ? " checked" : ""}>`)}
        </div>`;
    }).join("");
    return `<form class="wm-be-editor" data-kind="${def.kind}" data-check="${def.check.type}" data-when="${def.when}">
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
            ${field("every", input("every", def.every, "number", `min="1"`), "trigger timed")}
            ${field("random", input("random", def.random, "number", `min="0"`), "trigger")}
            ${field("triggerText", input("triggerText", def.triggerText, "text", `maxlength="120" placeholder="${esc(t("TriggerExample"))}"`), "trigger custom wide")}
            ${field("actionTrait", input("actionTrait", def.actionTrait, "text", `placeholder="fire"`), "trigger action wide")}
            ${field("check", select("check.type", CHECKS, def.check.type, (v) => t(`Check.${v}`)), "trigger")}
            ${field("dc", input("check.dc", def.check.dc, "number", `min="0"`), "trigger checked")}
            ${field("damage", input("damage", def.damage, "text", `placeholder="2d6, 3d8+4, auto"`), "trigger")}
            ${field("damageType", select("damageType", DAMAGE_TYPES, def.damageType, (v) => t(`Damage.${v}`)), "trigger")}
            ${field("onlyTraits", input("onlyTraits", def.onlyTraits.join(", "), "text", `placeholder="humanoid"`))}
            ${field("exceptTraits", input("exceptTraits", def.exceptTraits.join(", "), "text", `placeholder="undead, construct"`))}
            ${field("skipAirborne", `<input type="checkbox" name="skipAirborne"${def.skipAirborne ? " checked" : ""}>`)}
        </div>
        <table class="trigger"><thead><tr><th></th><th>${t("Field.mult")}</th><th>${t("Field.conditions")}</th><th>${t("Field.persistent")}</th></tr></thead><tbody>${degreeRows}</tbody></table>
        <fieldset class="trigger"><legend>${t("AvoidLegend")}</legend>${avoidRows}</fieldset>
        <fieldset class="passive"><legend>${t("GrantLegend")}</legend>${dropZone("grants", def.grants, t)}</fieldset>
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
