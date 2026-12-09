/** HTML of the Research window. Pure: everything comes in through `v`. */

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ROMAN = [["M", 1000], ["CM", 900], ["D", 500], ["CD", 400], ["C", 100], ["XC", 90], ["L", 50], ["XL", 40], ["X", 10], ["IX", 9], ["V", 5], ["IV", 4], ["I", 1]];
/** 1 -> I, 14 -> XIV (chapter numbers in the contents list) */
export const roman = (n) => { let out = ""; for (const [r, v] of ROMAN) while (n >= v) { out += r; n -= v; } return out || "0"; };
const plain = (s) => esc(s).replace(/\n/g, "<br>");

/**
 * @param {object} v
 * @param {boolean} v.isGM
 * @param {"play"|"edit"} v.mode
 * @param {(key: string, data?: object) => string} v.t
 * @param {object} v.pub public view {topics, order}
 * @param {object|null} v.full full data (GM only)
 * @param {string|null} v.topicId selected topic
 * @param {{id: string, name: string}[]} v.researchers
 * @param {string|null} v.actorId
 * @param {(skill: string) => number|null} v.modFor modifier of the selected researcher
 * @param {{actorId: string, itemId: string, name: string, img: string, qty: number, points: number}[]} v.docs
 * @param {string[]} v.skillNames
 * @param {(text: string) => string} [v.rich] enriched HTML for long texts
 */
export function renderResearchHtml(v) {
    const { t } = v;
    const editing = v.isGM && v.mode === "edit";
    const order = editing ? v.full.order : v.pub.order;
    const topics = editing ? v.full.topics : v.pub.topics;
    const selected = topics[v.topicId] ? v.topicId : order[0] ?? null;
    const rich = v.rich ?? plain;

    const list = order.map((id, index) => {
        const tp = topics[id];
        const hidden = editing && !tp.visible ? `<i class="fa-solid fa-eye-slash" data-tooltip="${esc(t("Hidden"))}"></i> ` : "";
        return `<button type="button" class="wm-topic-item${id === selected ? " active" : ""}" data-action="rsTab" data-topic="${id}"><span class="wm-topic-no">${roman(index + 1)}</span><span class="wm-topic-name">${hidden}${esc(tp.name)}</span><small>${tp.rp}</small></button>`;
    }).join("");
    const gmBar = v.isGM
        ? `<div class="wm-rs-gm"><button type="button" data-action="rsToggleMode"><i class="fa-solid ${editing ? "fa-eye" : "fa-pen"}"></i> ${t(editing ? "Mode.play" : "Mode.edit")}</button></div>`
        : "";
    const addTopic = editing ? `<button type="button" class="wm-add-topic" data-action="rsAddTopic"><i class="fa-solid fa-plus"></i> ${t("AddTopic")}</button>` : "";
    const left = `<aside class="wm-rs-left"><h4 class="wm-rs-toc-title">${t("Contents")}</h4><div class="wm-topic-list">${list || `<p class="wm-dig-note">${t(v.isGM ? "EmptyGM" : "EmptyPlayer")}</p>`}</div>${addTopic}</aside>`;
    let center = "", right = "";
    if (selected && editing) center = `<main class="wm-rs-center">${editTopic(topics[selected], v)}</main>`;
    else if (selected) {
        center = `<main class="wm-rs-center">${playTopic(topics[selected], v, rich, order.indexOf(selected) + 1)}</main>`;
        right = `<aside class="wm-rs-right">${sidePanel(topics[selected], v, rich)}</aside>`;
    } else center = `<main class="wm-rs-center"><p class="wm-dig-note wm-none">${t(v.isGM ? "EmptyGM" : "EmptyPlayer")}</p></main>`;
    return `<header class="wm-dig-header"><div class="wm-dig-title"><i class="fa-solid fa-book-open"></i> ${t("Title")}</div>${gmBar}</header>
        <div class="wm-rs-layout${right ? " three" : ""}">${left}${center}${right}</div>`;
}

/* ---------- play view ---------- */

function playTopic(tp, v, rich, page = 1) {
    const { t } = v;
    const thresholds = tp.thresholds.map((x) => x.unlocked
        ? `<li class="wm-th open"><h4><span class="wm-seal open"></span> ${esc(x.title)} <small>${x.rp} RP</small></h4><div>${rich(x.text)}</div></li>`
        : `<li class="wm-th locked"><span class="wm-seal"></span><span class="wm-redact">${t("Locked", { n: x.rp })}</span></li>`).join("");
    return `<div class="wm-topic-head"><h2>${esc(tp.name)} <small>${t("Level")} ${tp.level}</small></h2><div class="wm-rp"><span>${tp.rp}</span> RP</div></div>
        <div class="wm-orn" aria-hidden="true"><span>❦</span></div>
        ${tp.description ? `<div class="wm-topic-desc">${rich(tp.description)}</div>` : ""}
        <h3>${t("Findings")}</h3>${thresholds ? `<ul class="wm-ths">${thresholds}</ul>` : `<p class="wm-dig-note">${t("NoFindings")}</p>`}
        <footer class="wm-folio" aria-hidden="true">${page}</footer>`;
}

/** Right column: who is researching, the rolls and the documents */
function sidePanel(tp, v, rich) {
    const { t } = v;
    const who = v.researchers.length
        ? `<label class="wm-rs-who">${t("Researcher")} <select data-field="actor">${v.researchers.map((r) => `<option value="${r.id}"${r.id === v.actorId ? " selected" : ""}>${esc(r.name)}</option>`).join("")}</select></label>`
        : "";
    const checks = tp.checks.length ? tp.checks.map((c) => check(tp, c, v, rich)).join("") : `<p class="wm-dig-note">${t("NoChecks")}</p>`;
    return `<h4 class="wm-notes-title">${t("Notes")}</h4>${who}<h3>${t("Checks")}</h3><div class="wm-checks">${checks}</div>${documents(v)}`;
}

function check(tp, c, v, rich) {
    const { t } = v;
    const options = c.options.map((o) => {
        const mod = v.actorId ? v.modFor(o.skill) : null;
        const label = `${esc(o.skill)}${mod === null ? "" : ` ${mod >= 0 ? "+" : ""}${mod}`}${o.dc != null ? ` · ${t("DC")} ${o.dc}` : ""}`;
        const off = c.exhausted || mod === null || !v.actorId;
        return `<button type="button" class="wm-roll" data-action="rsRoll" data-topic="${tp.id}" data-check="${c.id}" data-skill="${esc(o.skill)}"${o.dc != null ? ` data-dc="${o.dc}"` : ""}${off ? " disabled" : ""}${mod === null ? ` data-tooltip="${esc(t("NoSkill"))}"` : ""}><i class="fa-solid fa-dice-d20"></i> ${label}</button>`;
    }).join("");
    return `<div class="wm-check${c.exhausted ? " exhausted" : ""}"><div class="wm-check-main"><b>${esc(c.label)}</b>${c.exhausted ? ` <span class="wm-ex">${t("Exhausted")}</span>` : ""}
        ${c.description ? `<div class="wm-dig-note">${rich(c.description)}</div>` : ""}</div><div class="wm-check-roll">${options}</div></div>`;
}

function documents(v) {
    const { t } = v;
    const open = Object.values(v.pub.topics).filter((x) => x.docOpen);
    if (!v.docs.length) return "";
    const topicOptions = open.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join("");
    const rows = v.docs.map((d) => `<li class="wm-doc"><img src="${esc(d.img)}" alt=""><span class="wm-doc-name">${esc(d.name)}${d.qty > 1 ? ` ×${d.qty}` : ""}<small>${esc(d.owner)} · ${t("Points", { n: d.points })}</small></span>
        <select data-doc-topic="${d.itemId}"${open.length ? "" : " disabled"}>${topicOptions}</select>
        <button type="button" data-action="rsStudy" data-actor="${d.actorId}" data-item="${d.itemId}"${open.length ? "" : " disabled"}><i class="fa-solid fa-book-reader"></i> ${t("Study")}</button></li>`).join("");
    return `<h3>${t("Documents")}</h3><p class="wm-dig-note">${t("DocumentsHint")}</p><ul class="wm-docs">${rows}</ul>`;
}

/* ---------- edit view (GM) ---------- */

const field = (path, value, type = "text", extra = "") => `<input type="${type}" data-path="${path}" value="${esc(value)}" ${extra}>`;
const area = (path, value, rows = 3) => `<textarea data-path="${path}" rows="${rows}">${esc(value)}</textarea>`;
const toggle = (path, on, label) => `<label class="wm-toggle"><input type="checkbox" data-path="${path}"${on ? " checked" : ""}> ${label}</label>`;

function editTopic(tp, v) {
    const { t } = v;
    const checks = tp.checks.map((c, i) => {
        const p = `checks.${i}`;
        const opts = c.options.map((o, j) => `<div class="wm-opt">${field(`${p}.options.${j}.skill`, o.skill, "text", `list="wm-skills" placeholder="${esc(t("Edit.Skill"))}"`)}
            <label>${t("DC")} ${field(`${p}.options.${j}.dc`, o.dc, "number", 'min="0" max="80"')}</label>
            <a data-action="rsRemove" data-list="options" data-check="${i}" data-index="${j}" data-tooltip="${esc(t("Edit.Remove"))}"><i class="fa-solid fa-xmark"></i></a></div>`).join("");
        return `<div class="wm-edit-check${c.visible ? "" : " hiddenrow"}">
            <div class="wm-edit-row">${toggle(`${p}.visible`, c.visible, `<i class="fa-solid fa-eye"></i> ${t("Edit.Revealed")}`)}
                ${field(`${p}.label`, c.label, "text", 'class="grow"')}
                <label>${t("Edit.MaxRp")} ${field(`${p}.maxRp`, c.maxRp, "number", 'min="0"')}</label>
                <span class="wm-dig-note">${c.rp}/${c.maxRp}</span>
                <a data-action="rsRemove" data-list="checks" data-index="${i}" data-tooltip="${esc(t("Edit.RemoveCheck"))}"><i class="fa-solid fa-trash"></i></a></div>
            ${area(`${p}.description`, c.description, 2)}
            <div class="wm-opts">${opts}<button type="button" class="wm-secondary" data-action="rsAdd" data-list="options" data-check="${i}"><i class="fa-solid fa-plus"></i> ${t("Edit.AddOption")}</button></div></div>`;
    }).join("");
    const ths = tp.thresholds.map((x, i) => {
        const p = `thresholds.${i}`;
        return `<div class="wm-edit-th${x.revealed || tp.rp >= x.rp ? " open" : ""}"><div class="wm-edit-row">
            <label>${t("Edit.AtRp")} ${field(`${p}.rp`, x.rp, "number", 'min="0"')}</label>${field(`${p}.title`, x.title, "text", 'class="grow"')}
            ${toggle(`${p}.revealed`, x.revealed, t("Edit.ForceReveal"))}
            <a data-action="rsRemove" data-list="thresholds" data-index="${i}" data-tooltip="${esc(t("Edit.Remove"))}"><i class="fa-solid fa-trash"></i></a></div>
            ${area(`${p}.text`, x.text, 3)}</div>`;
    }).join("");
    return `<datalist id="wm-skills">${v.skillNames.map((n) => `<option value="${esc(n)}">`).join("")}</datalist>
        <div class="wm-edit-head">
            <div class="wm-edit-row">${toggle("visible", tp.visible, `<i class="fa-solid fa-eye"></i> ${t("Edit.RevealedTopic")}`)}${field("name", tp.name, "text", 'class="grow"')}
                <label>${t("Level")} ${field("level", tp.level, "number", 'min="0" max="25"')}</label></div>
            ${area("description", tp.description, 3)}
            <div class="wm-edit-row">${toggle("showDc", tp.showDc, t("Edit.ShowDc"))}${toggle("showLocked", tp.showLocked, t("Edit.ShowLocked"))}
                <label>${t("Edit.DocMax")} ${field("docMax", tp.docMax, "number", 'min="0"')}</label><span class="wm-dig-note">${t("Edit.DocUsed", { n: tp.docRp })}</span></div>
            <div class="wm-edit-row"><b>${t("Edit.Total")}: ${tp.rp} RP</b>
                <button type="button" data-action="rsAdjust" data-delta="-1"><i class="fa-solid fa-minus"></i> 1</button><button type="button" data-action="rsAdjust" data-delta="1"><i class="fa-solid fa-plus"></i> 1</button><button type="button" data-action="rsAdjust" data-delta="5"><i class="fa-solid fa-angles-up"></i> 5</button>
                <button type="button" class="wm-secondary" data-action="rsReset"><i class="fa-solid fa-rotate-left"></i> ${t("Edit.Reset")}</button>
                <span class="grow"></span>
                <button type="button" class="wm-secondary" data-action="rsMove" data-dir="-1"><i class="fa-solid fa-arrow-left"></i></button><button type="button" class="wm-secondary" data-action="rsMove" data-dir="1"><i class="fa-solid fa-arrow-right"></i></button>
                <button type="button" class="wm-danger" data-action="rsDelTopic"><i class="fa-solid fa-trash"></i> ${t("Edit.DeleteTopic")}</button></div></div>
        <h3>${t("Checks")} <button type="button" class="wm-secondary" data-action="rsAdd" data-list="checks"><i class="fa-solid fa-plus"></i> ${t("Edit.AddCheck")}</button></h3>
        <p class="wm-dig-note">${t("Edit.ChecksHint")}</p>${checks || `<p class="wm-dig-note">${t("NoChecks")}</p>`}
        <h3>${t("Findings")} <button type="button" class="wm-secondary" data-action="rsAdd" data-list="thresholds"><i class="fa-solid fa-plus"></i> ${t("Edit.AddThreshold")}</button></h3>
        <p class="wm-dig-note">${t("Edit.ThresholdsHint")}</p>${ths || `<p class="wm-dig-note">${t("NoFindings")}</p>`}`;
}
