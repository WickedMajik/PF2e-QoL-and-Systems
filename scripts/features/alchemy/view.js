/** Pure HTML for the alchemist's lab window. `t` translates, `esc` escapes. */
import { CATEGORIES } from "./data.js";

/** Liquid colour by what is being brewed */
export const LIQUID = {
    fire: "#e8632b", cold: "#6fc3e8", electricity: "#f1d548", acid: "#8bd13a",
    heal: "#d6407a", perception: "#e0b43a", speed: "#46d1c2", fortitude: "#a07a4a", will: "#8e6bd6", none: "#5d5040",
};

export const liquidOf = (result) => {
    if (!result?.profile) return LIQUID.none;
    if (result.kind === "bomb") return LIQUID[result.profile.element];
    return result.kind === "heal" ? LIQUID.heal : LIQUID[result.profile.buff];
};

/** What the finished item does, as short lines for the label */
export function previewLines(result, t) {
    const p = result.profile;
    if (!p) return [];
    if (result.kind === "bomb") {
        const lines = [
            [t("Stat.Damage"), `${p.dice}${p.die} ${t(`Element.${p.element}`)}${p.persistent ? ` + ${p.persistent} ${t("Stat.Persistent")}` : ""}`],
            [t("Stat.Splash"), `${p.splash} (${p.radius} ft)`],
            [t("Stat.Range"), `${p.range} ft`],
            [t("Stat.Attack"), p.bonus ? `+${p.bonus}` : "+0"],
        ];
        for (const n of p.notes) lines.push([t("Stat.Rider"), t(`Note.${n.code}`, { feet: n.data?.feet })]);
        return lines;
    }
    if (result.kind === "heal") {
        const long = p.tempHP || p.ward;
        return [[t("Stat.Heals"), p.formula], ...(p.tempHP ? [[t("Stat.TempHP"), p.tempHP]] : []), ...(p.ward ? [[t("Stat.Ward"), `+${p.ward}`]] : []), ...(long ? [[t("Stat.Effect"), `10 ${t("Unit.minutes")}`]] : [])];
    }
    return [
        [t(`Buff.${p.buff}`), `+${p.bonus} ${t(`BonusType.${p.type}`)}`],
        [t("Stat.Lasts"), `${p.value} ${t(`Unit.${p.unit}`)}`],
        ...(p.ward ? [[t("Stat.Ward"), `+${p.ward}`]] : []),
    ];
}

function flaskSvg(color, fill, bubbling) {
    const top = 138 - 92 * fill;
    const bubbles = bubbling ? [0, 1, 2, 3, 4].map((i) => `<circle class="wm-al-bub b${i}" cx="${48 + i * 9}" cy="130" r="${2 + (i % 3)}"/>`).join("") : "";
    return `<svg class="wm-al-flask" viewBox="0 0 120 150" aria-hidden="true">
        <defs><clipPath id="wm-al-clip"><path d="M45 8h30v38l32 62q10 24-12 30h-70q-22-6-12-30l32-62z"/></clipPath></defs>
        <g clip-path="url(#wm-al-clip)">
            <rect x="0" y="${top}" width="120" height="${150 - top}" fill="${color}" opacity="0.9" class="wm-al-liquid"/>
            <path class="wm-al-wave" d="M-20 ${top}q10-6 20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0v8h-160z" fill="${color}"/>
            ${bubbles}
        </g>
        <path d="M45 8h30v38l32 62q10 24-12 30h-70q-22-6-12-30l32-62z" fill="none" class="wm-al-glass"/>
        <path d="M41 8h38" class="wm-al-cork"/>
    </svg>`;
}

export function alchemyHtml(v, t, esc) {
    const { result } = v;
    const jar = (o) => `<button type="button" class="wm-al-jar${o.selected ? " on" : ""}" data-action="alPick" data-key="${esc(o.key)}" ${o.reason && !o.selected ? "disabled" : ""}>
        <img src="${esc(o.def.img)}" alt="">
        <span class="wm-al-jname">${esc(o.name)}${o.quantity === null ? "" : ` <em>&times;${o.quantity}</em>`}</span>
        <span class="wm-al-jtext">${esc(o.text)}</span>
        <span class="wm-al-tags">${o.def.tags.map((tag) => `<i>${esc(tag)}</i>`).join("")}</span>
        ${o.reason && !o.selected ? `<span class="wm-al-why">${esc(o.reason)}</span>` : ""}
    </button>`;
    const shelves = CATEGORIES.map((c) => {
        const rows = v.shelf.filter((o) => o.def.category === c);
        return `<div class="wm-al-shelf-row"><h4>${esc(t(`Category.${c}`))}<small>${esc(t(`Role.${c}`))}</small></h4>${rows.length ? rows.map(jar).join("") : `<p class="wm-al-empty">${esc(t("NoneOwned"))}</p>`}</div>`;
    }).join("");

    const baseSlot = v.base
        ? `<div class="wm-al-slot base full"><button type="button" class="wm-al-take" data-action="alRemove" data-slot="base"><img src="${esc(v.base.def.img)}" alt=""><span>${esc(v.base.name)}</span></button><button type="button" class="wm-al-x" data-action="alRemove" data-slot="base" title="${esc(t("Remove"))}">&times;</button></div>`
        : `<div class="wm-al-slot base"><span class="wm-al-slotname">${esc(t("Slot.base"))}</span></div>`;
    const modSlots = Array.from({ length: Math.max(v.slotMax, v.mods.length) }, (_, i) => {
        const m = v.mods[i];
        if (m) {
            const free = result.resonant.includes(m.def.id);
            return `<div class="wm-al-slot full${free ? " resonant" : ""}"><button type="button" class="wm-al-take" data-action="alRemove" data-slot="${i}"><img src="${esc(m.def.img)}" alt=""><span>${esc(m.name)}</span></button><button type="button" class="wm-al-x" data-action="alRemove" data-slot="${i}" title="${esc(t("Remove"))}">&times;</button>${free ? `<em class="wm-al-res">${esc(t("Resonant"))}</em>` : ""}</div>`;
        }
        return `<div class="wm-al-slot"><span class="wm-al-slotname">${esc(t("Slot.modifier"))}</span></div>`;
    }).join("");
    const locked = v.slotMax === 0 ? `<p class="wm-al-hint">${esc(t("NoSlots"))}</p>` : "";

    const lines = previewLines(result, t).map(([k, val]) => `<li><span>${esc(k)}</span><b>${esc(val)}</b></li>`).join("");
    const fill = v.base ? Math.min(0.9, 0.55 + v.mods.length * 0.12) : 0.18;
    const problems = [...v.errors, ...v.missing].map((x) => `<p class="wm-al-problem">${esc(x)}</p>`).join("");
    return `<div class="wm-al">
        <section class="wm-al-shelves">${shelves}</section>
        <section class="wm-al-bench">
            <div class="wm-al-glassbox">${flaskSvg(v.color, fill, !!v.base)}</div>
            <div class="wm-al-slots">${baseSlot}<span class="wm-al-plus">+</span>${modSlots}</div>
            ${locked}
            <p class="wm-al-hint">${esc(t("SlotCount", { used: v.mods.length, max: v.slotMax }))}</p>
        </section>
        <aside class="wm-al-label">
            <input type="text" data-field="name" value="${esc(v.name)}" placeholder="${esc(v.defaultName)}">
            ${v.base ? `<p class="wm-al-kind">${esc(t(`Kind.${result.kind}`))} &middot; ${esc(t("ItemLevel", { level: result.itemLevel }))}</p>` : `<p class="wm-al-hint">${esc(t("PickBase"))}</p>`}
            <ul class="wm-al-stats">${lines}</ul>
            <p class="wm-al-dc">${esc(t("DC", { dc: v.dc }))}</p>
            <p class="wm-al-hint">${esc(t("Yield"))}</p>
            ${problems}
            ${v.isGM ? `<label class="wm-al-free"><input type="checkbox" data-field="free" ${v.free ? "checked" : ""}> ${esc(t("Free"))}</label>` : ""}
            <button type="button" class="wm-al-go" data-action="alBrew" ${v.canBrew ? "" : "disabled"}><i class="fa-solid fa-flask"></i> ${esc(t("Go"))}</button>
        </aside>
    </div>`;
}
