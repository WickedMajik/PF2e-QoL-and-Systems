/** Pure HTML for the forge and component windows. `t` translates, `esc` escapes. */
import { CATEGORIES, METALS, slotType } from "./data.js";

const HANDS = { "1": "1", "2": "2", "1+": "1+" };

export function slotLabel(slot, family, t) {
    const type = slotType(slot);
    if (type === "head" && ["sword", "knife"].includes(family)) return t("Slot.blade");
    if (type === "handle" && ["sword", "knife"].includes(family)) return t("Slot.hilt");
    return t(`Slot.${type}`);
}

export function forgeHtml(v, t, esc) {
    const { mold, result, price } = v;
    const molds = v.molds.map((m) => `<button type="button" data-action="fgMold" data-id="${esc(m.id)}" class="wm-fg-mold${m.id === mold.id ? " on" : ""}"><img src="${esc(m.img)}" alt=""><span>${esc(m.name)}</span></button>`).join("");
    const metals = Object.entries(METALS).map(([id, m]) => {
        const locked = m.special && !v.grades[id].length;
        const min = m.special ? Math.min(...Object.values(m.grades).map(([level]) => level)) : 0;
        return `<option value="${id}" ${id === v.metal ? "selected" : ""} ${locked ? "disabled" : ""}>${esc(m.name)}${locked ? ` (${esc(t("FromLevel", { level: min }))})` : ""}</option>`;
    }).join("");
    const gradeSelect = METALS[v.metal].special ? `<select data-field="grade">${v.grades[v.metal].map((g) => `<option value="${g}" ${g === v.grade ? "selected" : ""}>${esc(t(`Grade.${g}`))}</option>`).join("")}</select>` : "";
    const slots = v.slots.map((s) => `<div class="wm-fg-slot${s.id === "enchant" ? " wm-fg-enchant" : ""}${s.id === v.activeSlot ? " on" : ""}${s.part ? " full" : ""}">
        <button type="button" class="wm-fg-pick" data-action="fgSlot" data-slot="${s.id}">
            <span class="wm-fg-kind">${esc(slotLabel(s.id, mold.family, t))}</span>
            ${s.part ? `<img src="${esc(s.part.img)}" alt=""><span>${esc(s.part.name)}</span>` : `<span class="wm-fg-empty">${esc(t("Empty"))}</span>`}
        </button>
        ${s.part ? `<button type="button" class="wm-fg-clear" data-action="fgClear" data-slot="${s.id}" title="${esc(t("Remove"))}">&times;</button>` : ""}
    </div>`).join("");
    const options = v.options.length ? v.options.map((o) => `<button type="button" class="wm-fg-part${o.selected ? " on" : ""}" data-action="fgPart" data-id="${esc(o.part.id)}" ${o.reason && !o.selected ? "disabled" : ""}>
        <img src="${esc(o.part.img)}" alt="">
        <span class="wm-fg-name">${esc(o.part.name)}${o.quantity ? ` <em>&times;${o.quantity}</em>` : ""}</span>
        <span class="wm-fg-cost">${o.part.cost > 0 ? "+" : ""}${o.part.cost}</span>
        <span class="wm-fg-text">${esc(o.text)}</span>
        ${o.reason && !o.selected ? `<span class="wm-fg-why">${esc(o.reason)}</span>` : ""}
    </button>`).join("") : `<p class="wm-fg-hint">${esc(t("NoComponents"))}</p>`;
    const alloy = result.alloy ? ` + ${result.alloy.flat ?? `1${result.alloy.size}`} ${result.alloy.type}` : "";
    const die = `1${result.die} ${mold.damageType}${alloy}`;
    const stats = [
        [t("Stat.Damage"), die],
        [t("Stat.Hands"), HANDS[result.hands]],
        [t("Stat.Bulk"), result.bulk === 0.1 ? "L" : result.bulk],
        ...(result.range ? [[t("Stat.Range"), `${result.range} ft`]] : []),
        [t("Stat.Level"), v.level],
    ].map(([k, val]) => `<li><span>${esc(k)}</span><b>${esc(val)}</b></li>`).join("");
    const chips = result.traits.map((x) => `<span class="wm-fg-chip">${esc(x)}</span>`).join("") || `<span class="wm-fg-hint">${esc(t("NoTraits"))}</span>`;
    const pay = [
        price.chunks ? t("Pay.Chunks", { n: price.chunks, name: METALS[v.metal].chunk.name, have: v.chunksHave }) : null,
        t("Pay.Coins", { coins: v.coinsText, have: v.coinsHave }),
    ].filter(Boolean).map((x) => `<p>${esc(x)}</p>`).join("");
    const problems = [...v.errors, ...v.missing].map((x) => `<p class="wm-fg-why">${esc(x)}</p>`).join("");
    return `<div class="wm-fg">
        <nav class="wm-fg-molds">${molds}</nav>
        <div class="wm-fg-bench">
            <div class="wm-fg-metal"><label>${esc(t("Weapon"))}</label><select data-field="category">${CATEGORIES.map((c) => `<option value="${c}" ${c === mold.category ? "selected" : ""}>${esc(t(`Category.${c}`))} (${esc(v.proficiency[c])})</option>`).join("")}</select><label>${esc(t("Metal"))}</label><select data-field="metal">${metals}</select>${gradeSelect}</div>
            <div class="wm-fg-slots">${slots}</div>
            <p class="wm-fg-hint">${esc(t("SlotCount", { used: v.used, max: v.max }))}</p>
            <div class="wm-fg-parts">${options}</div>
        </div>
        <aside class="wm-fg-preview">
            <input type="text" data-field="name" value="${esc(v.name)}" placeholder="${esc(v.defaultName)}">
            <ul class="wm-fg-stats">${stats}</ul>
            <div class="wm-fg-chips">${chips}</div>
            <p class="wm-fg-points${result.points > result.budget ? " over" : ""}">${esc(t("Points", { used: result.points, budget: result.budget }))}</p>
            <p class="wm-fg-dc">${esc(t("DC", { dc: v.dc }))}</p>
            <div class="wm-fg-pay">${pay}</div>
            ${problems}
            ${v.isGM ? `<label class="wm-fg-free"><input type="checkbox" data-field="free" ${v.free ? "checked" : ""}> ${esc(t("Free"))}</label>` : ""}
            <button type="button" class="wm-fg-go" data-action="fgForge" ${v.canForge ? "" : "disabled"}>${esc(t("Go"))}</button>
        </aside>
    </div>`;
}
