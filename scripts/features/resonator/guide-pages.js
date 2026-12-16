/**
 * The Resonator guide, as plain data (no Foundry globals): one overview page plus one page per set,
 * generated from the set and component data so it never goes out of date.
 */
import { SETS, SLOTS, SLOT_ROLE, ROMAN, componentsOf } from "./data.js";
import { setPreview } from "./build.js";

export const GUIDE_VERSION = 1;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const overview = () => `
<h2>What is the Resonator?</h2>
<p>A personal device every character carries. It has three slots: <strong>Lens</strong> (offense), <strong>Regulator</strong> (defense) and <strong>Core</strong> (utility). Each slot holds one component, and each component gives a small bonus or a small utility.</p>
<h2>Components</h2>
<ul>
<li>Components are found in digs and go into the party's shared <em>bay</em> in the Resonator window. Anyone can see who has installed what.</li>
<li>Every component has three tiers (I, II, III). Tier II opens at level 8 and tier III at level 15.</li>
<li>You change components only during the daily preparations.</li>
<li>Some components have a toggle on the Resonator item (for example "I am Seeking"): switch it on when it applies.</li>
</ul>
<h2>Sets</h2>
<p>Components belong to a set. Two matching components unlock the set's ability. A third matching component improves it. If your components do not match, you still get each component's own bonus.</p>
<h2>Upgrading a component</h2>
<p>Feed three spare components of the same tier into one component of that tier to raise it by one tier. You can only upgrade to a tier your level allows.</p>
<h2>For the GM</h2>
<ul>
<li>In the Dig finds window you can switch each set on or off, so players cannot aim for one set.</li>
<li>You can give any character a device from the Resonator strip on their sheet.</li>
<li>The ${SETS.length} sets are described on the next pages.</li>
</ul>`;

const setPage = (set) => {
    const preview = setPreview(set.id);
    const abilities = preview.map((p) => `<h3>${p.pieces} pieces: ${esc(p.name)} <small>(${esc(p.cost)})</small></h3><p>${p.body}</p>`).join("");
    const parts = SLOTS.map((slot) => {
        const comps = componentsOf(set.id, slot).map((c) => `<h4>${esc(c.name)}</h4><ul>${c.tiers.map((t, i) => `<li><strong>${ROMAN[i + 1]}.</strong> ${t}</li>`).join("")}</ul>${c.notes ? `<p><em>${c.notes}</em></p>` : ""}`).join("");
        return `<h2>${cap(slot)} (${SLOT_ROLE[slot]})</h2>${comps}`;
    }).join("");
    return `<p><em>${esc(set.theme)}</em></p><h2>Set bonus</h2>${abilities}${parts}`;
};

/** @returns {{name: string, html: string}[]} the journal pages, in order */
export function guidePages() {
    return [{ name: "Resonator overview", html: overview() }, ...SETS.map((s) => ({ name: `${s.name} set`, html: setPage(s) }))];
}
