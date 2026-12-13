/**
 * What an enchanted weapon brings with it: an innate spellcasting entry with its cantrip, and actions. They are
 * created for whoever holds the weapon and removed with it.
 */
import { MODULE_ID } from "../../config.js";
import { waveDice } from "./rules.js";

const t = (key, data) => (data ? game.i18n.format(`PF2E_TWEAKS.Forge.${key}`, data) : game.i18n.localize(`PF2E_TWEAKS.Forge.${key}`));
const tag = (weaponId) => ({ [MODULE_ID]: { grantedBy: weaponId } });

function action(weapon, { name, type, actions = null, frequency = null, text }) {
    return {
        name: `${name} (${weapon.name})`, type: "action", img: weapon.img,
        system: {
            actionType: { value: type }, actions: { value: actions }, category: "offensive",
            ...(frequency ? { frequency: { ...frequency, value: frequency.max } } : {}),
            traits: { rarity: "common", value: ["magical"] }, description: { value: text },
        },
        flags: tag(weapon.id),
    };
}

async function grant(weapon) {
    const actor = weapon.actor;
    const { grants = [], level = 1, dc = 15 } = weapon.flags[MODULE_ID].enchant;
    const actions = [];
    for (const g of grants) {
        if (g.type === "wave") {
            actions.push(action(weapon, {
                name: t("Wave.Name"), type: "action", actions: 2, frequency: { max: 1, per: "day" },
                text: `<p>${t("Wave.Text")}</p><p>@Template[type:line|distance:60] @Damage[${waveDice(level)}d6[${g.value}]|options:area-damage] @Check[reflex|dc:${dc}|basic]</p>`,
            }));
        } else if (g.type === "return") {
            actions.push(action(weapon, { name: t("Return.Name"), type: "action", actions: 1, text: `<p>${t("Return.Text")}</p>` }));
        } else if (g.type === "cantrip") {
            const spell = await fromUuid(g.value);
            if (spell?.type !== "spell") { ui.notifications.warn(t("NoSpell", { name: weapon.name })); continue; }
            const [entry] = await actor.createEmbeddedDocuments("Item", [{
                name: weapon.name, type: "spellcastingEntry",
                system: { tradition: { value: spell.system.traits.traditions?.[0] ?? "arcane" }, prepared: { value: "innate" }, ability: { value: "cha" }, proficiency: { value: 1 } },
                flags: tag(weapon.id),
            }]);
            const source = spell.toObject();
            delete source._id;
            source.system.location = { value: entry.id };
            source.flags = { ...source.flags, ...tag(weapon.id) };
            await actor.createEmbeddedDocuments("Item", [source]);
        }
    }
    if (actions.length) await actor.createEmbeddedDocuments("Item", actions);
}

const grantedBy = (actor, id) => actor.items.filter((i) => i.flags?.[MODULE_ID]?.grantedBy === id);

/** Item hooks: only the client that moved the weapon acts */
export function onCreateItem(item, options, userId) {
    if (userId !== game.user.id || item.actor?.type !== "character" || item.type !== "weapon" || !item.flags?.[MODULE_ID]?.enchant) return;
    if (!grantedBy(item.actor, item.id).length) grant(item).catch((e) => console.error("PF2e WickedMajik | Forge enchantment", e));
}

export async function onDeleteItem(item, options, userId) {
    const actor = item.actor;
    if (userId !== game.user.id || !actor || !item.flags?.[MODULE_ID]?.enchant) return;
    // spells first: removing their entry can take them with it
    for (const spells of [true, false]) {
        const ids = grantedBy(actor, item.id).filter((i) => (i.type === "spell") === spells).map((i) => i.id);
        if (ids.length) await actor.deleteEmbeddedDocuments("Item", ids);
    }
}
