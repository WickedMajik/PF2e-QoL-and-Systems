/**
 * Resonator sets, batch 1: Vitality, Archive, Cooperation and Gravity. Same shape as the first four sets in data.js:
 * two components per slot (Lens = offense, Regulator = defense, Core = utility), three tiers each (levels 1-7, 8-14, 15+),
 * and a resonance ability that unlocks at 2 matching pieces and improves at 3.
 * Rules that PF2e can apply are rule elements; the rest is text. Conditions the player switches on (an Aid check, a trap)
 * are toggles listed in TOGGLES in data.js.
 */
import { bonus, by, heal, LEVEL_SCALE } from "./helpers.js";

const level = LEVEL_SCALE;
const SKILLS_KNOWLEDGE = ["arcana", "crafting", "medicine", "nature", "occultism", "religion", "society", "survival"];
const SKILLS_LORE = ["arcana", "nature", "occultism", "religion", "society"];

export const UTILITY_SETS = [
    {
        id: "vitality", name: "Vitality", theme: "Healing, recovery, and keeping allies on their feet.",
        icon: "fa-solid fa-heart-pulse", color: "#ff7a9c", img: "icons/svg/heal.svg",
        ability: {
            name: "Surge of Life", actions: 2, frequency: { max: 1, per: "day" },
            effect: (pieces) => `A creature within 30 feet (you can choose yourself) regains ${heal(`${pieces >= 3 ? 3 : 2}*@actor.level`)} Hit Points.${pieces >= 3 ? " You also reduce its sickened value by 1." : ""}`,
        },
    },
    {
        id: "archive", name: "Archive", theme: "Lore, deciphering, and the study of old things.",
        icon: "fa-solid fa-book-open", color: "#5fb8ff", img: "icons/svg/book.svg",
        ability: {
            name: "Eureka", actions: "free", frequency: { max: 1, per: "day" },
            trigger: "You get a failure or a critical failure on a Recall Knowledge, Decipher Writing, Identify Magic, or Learn a Spell check.",
            effect: (pieces) => `You reroll the check and use the new result. This is a fortune effect, and you cannot use Eureka again on the same check.${pieces >= 3 ? " Eureka also works on any Arcana, Crafting, Nature, Occultism, Religion, or Society check." : ""}`,
        },
    },
    {
        id: "cooperation", name: "Cooperation", theme: "Aiding allies and working as a team.",
        icon: "fa-solid fa-handshake", color: "#ff9a5c", img: "icons/svg/upgrade.svg",
        ability: {
            name: "Ready Hands", actions: "reaction", frequency: { max: 1, per: "PT10M" },
            trigger: "An ally within 30 feet is about to use an action that requires a skill check or attack roll.",
            effect: (pieces) => `You Aid that ally without having prepared to help first. You make the Aid check as normal: the GM chooses the check and its DC.${pieces >= 3 ? " If you succeed, treat the result as a critical success." : ""}`,
        },
    },
    {
        id: "gravity", name: "Gravity", theme: "Weight, balance, and moving what should not move.",
        icon: "fa-solid fa-weight-hanging", color: "#aab4c8", img: "icons/svg/aura.svg",
        ability: {
            name: "Suspend", actions: 1, frequency: { max: 1, per: "PT10M" },
            effect: (pieces) => `${pieces >= 3 ? "Choose up to two items you are holding, each of no more than 2 Bulk." : "Choose one item you are holding that has no more than 1 Bulk."} The ${pieces >= 3 ? "items float" : "item floats"} beside you until the end of your next turn, so your ${pieces >= 3 ? "hands are" : "hand is"} free. A floating item cannot be used. You can take it back with an Interact action; otherwise it drops at your feet when the effect ends.`,
        },
    },
];

export const UTILITY_COMPONENTS = [
    /* Vitality */
    { id: "vitality-lens-a", set: "vitality", slot: "lens", name: "Medic's Eye",
        tiers: by("You gain a +1 item bonus to Medicine checks.", "You gain a +2 item bonus to Medicine checks.", "You gain a +3 item bonus to Medicine checks."),
        rules: bonus("medicine", [], "Medic's Eye") },
    { id: "vitality-lens-b", set: "vitality", slot: "lens", name: "Vital Siphon",
        tiers: by(...level.words.map((w) => `When you reduce a creature to 0 Hit Points, you gain temporary Hit Points equal to ${w}.`)),
        notes: "The temporary Hit Points last 1 minute and do not stack with other temporary Hit Points; keep the higher amount.",
        action: (tier) => ({ name: "Vital Siphon", actions: "free", text: `You gain temporary Hit Points equal to ${level.words[tier - 1]}, for 1 minute. They do not stack with other temporary Hit Points.`, trigger: "You reduce a creature to 0 Hit Points.", frequency: { max: 1, per: "turn" } }) },
    { id: "vitality-regulator-a", set: "vitality", slot: "regulator", name: "Hardy Pulse",
        tiers: by("You gain a +1 item bonus to Fortitude saving throws.", "You gain a +2 item bonus to Fortitude saving throws.", "You gain a +3 item bonus to Fortitude saving throws."),
        rules: bonus("fortitude", [], "Hardy Pulse") },
    { id: "vitality-regulator-b", set: "vitality", slot: "regulator", name: "Life Ward",
        tiers: by("Gain resistance 2 to void damage.", "Gain resistance 4 to void damage.", "Gain resistance 6 to void damage."),
        rules: (tier) => [{ key: "Resistance", type: "void", value: tier * 2 }] },
    { id: "vitality-core-a", set: "vitality", slot: "core", name: "Remote Aid",
        tiers: by("You can Administer First Aid to a creature up to 10 feet away, as long as you can see it.", "You can Administer First Aid to a creature up to 20 feet away, as long as you can see it.", "You can Administer First Aid to a creature up to 30 feet away, as long as you can see it."),
        notes: "This replaces the usual requirement to be adjacent. You still need healer's tools." },
    { id: "vitality-core-b", set: "vitality", slot: "core", name: "Cleansing Pulse",
        tiers: by("Once per day, as 1 action, reduce your sickened value by 1.", "Once per day, as 1 action, reduce your sickened or enfeebled value by 1.", "Once per day, as 1 action, reduce your sickened, enfeebled, clumsy, or stupefied value by 1."),
        action: (tier) => ({ name: "Cleansing Pulse", actions: 1, text: `Reduce your ${["sickened value", "sickened or enfeebled value (your choice)", "sickened, enfeebled, clumsy, or stupefied value (your choice)"][tier - 1]} by 1.`, frequency: { max: 1, per: "day" } }) },

    /* Archive */
    { id: "archive-lens-a", set: "archive", slot: "lens", name: "Glyph Reader",
        tiers: by("You gain a +1 item bonus to checks to Decipher Writing.", "You gain a +2 item bonus to checks to Decipher Writing.", "You gain a +3 item bonus to checks to Decipher Writing."),
        rules: bonus(SKILLS_LORE, ["action:decipher-writing"], "Glyph Reader") },
    { id: "archive-lens-b", set: "archive", slot: "lens", name: "Index Mind",
        tiers: by("You gain a +1 item bonus to checks to Recall Knowledge.", "You gain a +2 item bonus to checks to Recall Knowledge.", "You gain a +3 item bonus to checks to Recall Knowledge."),
        rules: bonus(SKILLS_KNOWLEDGE, ["action:recall-knowledge"], "Index Mind") },
    { id: "archive-regulator-a", set: "archive", slot: "regulator", name: "Mind Lock",
        tiers: by("You gain a +1 item bonus to Will saves against mental effects.", "You gain a +2 item bonus to Will saves against mental effects.", "You gain a +3 item bonus to Will saves against mental effects."),
        rules: bonus("will", ["item:trait:mental"], "Mind Lock") },
    { id: "archive-regulator-b", set: "archive", slot: "regulator", name: "Trapwise",
        tiers: by("You gain a +1 item bonus to AC and saving throws against traps and hazards.", "You gain a +2 item bonus to AC and saving throws against traps and hazards.", "You gain a +3 item bonus to AC and saving throws against traps and hazards."),
        notes: "Switch on the toggle on the Resonator when a trap or hazard is the threat.",
        toggles: ["hazard"], rules: bonus(["ac", "saving-throw"], ["wm-hazard"], "Trapwise") },
    { id: "archive-core-a", set: "archive", slot: "core", name: "Translator",
        tiers: by("You can Cast Translate as a 2nd-rank innate arcane spell once per day.", "You can Cast Translate as a 3rd-rank innate arcane spell once per day.", "You can Cast Translate as a 4th-rank innate arcane spell once per day.") },
    { id: "archive-core-b", set: "archive", slot: "core", name: "Read Aura",
        tiers: by("You gain a +1 item bonus to checks to Identify Magic.", "You gain a +2 item bonus to checks to Identify Magic.", "You gain a +3 item bonus to checks to Identify Magic."),
        rules: bonus(["arcana", "nature", "occultism", "religion"], ["action:identify-magic"], "Read Aura") },

    /* Cooperation */
    { id: "cooperation-lens-a", set: "cooperation", slot: "lens", name: "Guiding Hand",
        tiers: by("You gain a +1 item bonus to your Aid checks.", "You gain a +2 item bonus to your Aid checks.", "You gain a +3 item bonus to your Aid checks."),
        notes: "Switch on the toggle on the Resonator before you roll the Aid check. Aid is a reaction: you prepare on your turn, then roll when your ally acts, against a DC the GM sets (typically 15).",
        toggles: ["aiding"], rules: bonus(["skill-check", "perception", "attack-roll"], ["wm-aiding"], "Guiding Hand") },
    { id: "cooperation-lens-b", set: "cooperation", slot: "lens", name: "Steady Rhythm",
        tiers: by("The first time you repeat an Aid on the same creature or task, the DC does not rise.", "The first two times you repeat an Aid on the same creature or task, the DC does not rise.", "The DC to Aid the same creature or task never rises because of repetition."),
        notes: "Only matters when the GM would raise the DC because you keep helping with the same thing." },
    { id: "cooperation-regulator-a", set: "cooperation", slot: "regulator", name: "Linked Ward",
        tiers: by(...level.words.map((w) => `When you succeed at an Aid check, the ally you aided gains temporary Hit Points equal to ${w}.`)),
        notes: "The temporary Hit Points last 1 minute and do not stack with other temporary Hit Points.",
        action: (tier) => ({ name: "Linked Ward", actions: "free", text: `The ally you aided gains temporary Hit Points equal to ${level.words[tier - 1]}, for 1 minute. They do not stack with other temporary Hit Points.`, trigger: "You succeed or critically succeed at an Aid check." }) },
    { id: "cooperation-regulator-b", set: "cooperation", slot: "regulator", name: "Shared Ward",
        tiers: by("Once per 10 minutes, as a reaction, give an ally within 10 feet resistance 2 to all damage from the triggering effect.", "Once per 10 minutes, as a reaction, give an ally within 10 feet resistance 4 to all damage from the triggering effect.", "Once per 10 minutes, as a reaction, give an ally within 10 feet resistance 6 to all damage from the triggering effect."),
        action: (tier) => ({ name: "Shared Ward", actions: "reaction", text: `The ally gains resistance ${tier * 2} to all damage from the triggering effect, applied to that damage.`, trigger: "An ally within 10 feet takes damage.", frequency: { max: 1, per: "PT10M" } }) },
    { id: "cooperation-core-a", set: "cooperation", slot: "core", name: "Long Reach",
        tiers: by("You can prepare to Aid, and Aid, an ally up to 30 feet away if you can see them.", "You can prepare to Aid, and Aid, an ally up to 60 feet away if you can see them.", "You can prepare to Aid, and Aid, an ally up to 120 feet away if you can see them."),
        notes: "This is the 'reasonable spot' the Aid action asks for; the GM can still say a task needs you closer." },
    { id: "cooperation-core-b", set: "cooperation", slot: "core", name: "Rallying Pulse",
        tiers: by(...level.words.map((w) => `Once per day, when you roll initiative, you and each ally within 30 feet gain temporary Hit Points equal to ${w}.`)),
        notes: "The temporary Hit Points last 1 minute and do not stack with other temporary Hit Points.",
        action: (tier) => ({ name: "Rallying Pulse", actions: "free", text: `You and each ally within 30 feet gain temporary Hit Points equal to ${level.words[tier - 1]}, for 1 minute. They do not stack with other temporary Hit Points.`, trigger: "You roll initiative.", frequency: { max: 1, per: "day" } }) },

    /* Gravity */
    { id: "gravity-lens-a", set: "gravity", slot: "lens", name: "Pressing Weight",
        tiers: by("You gain a +1 item bonus to Athletics checks to Shove and Trip.", "You gain a +2 item bonus to Athletics checks to Shove and Trip.", "You gain a +3 item bonus to Athletics checks to Shove and Trip."),
        rules: bonus("athletics", [{ or: ["action:shove", "action:trip"] }], "Pressing Weight") },
    { id: "gravity-lens-b", set: "gravity", slot: "lens", name: "Featherstep",
        tiers: by("You gain a +1 item bonus to Acrobatics checks to Balance and Tumble Through.", "You gain a +2 item bonus to Acrobatics checks to Balance and Tumble Through.", "You gain a +3 item bonus to Acrobatics checks to Balance and Tumble Through."),
        rules: bonus("acrobatics", [{ or: ["action:balance", "action:tumble-through"] }], "Featherstep") },
    { id: "gravity-regulator-a", set: "gravity", slot: "regulator", name: "Cushion Field",
        tiers: by("When you fall, treat the fall as 10 feet shorter.", "When you fall, treat the fall as 20 feet shorter.", "When you fall, treat the fall as 30 feet shorter.") },
    { id: "gravity-regulator-b", set: "gravity", slot: "regulator", name: "Grounded Stance",
        tiers: by("You gain a +1 item bonus to your Fortitude and Reflex DCs against Shove, Trip, and other effects that would move you or knock you prone.", "You gain a +2 item bonus to your Fortitude and Reflex DCs against Shove, Trip, and other effects that would move you or knock you prone.", "You gain a +3 item bonus to your Fortitude and Reflex DCs against Shove, Trip, and other effects that would move you or knock you prone."),
        notes: "Add the bonus to those defenses yourself when the effect is rolled against you." },
    { id: "gravity-core-a", set: "gravity", slot: "core", name: "Weightless Pack",
        tiers: by("Both your Bulk limit and the Bulk you can carry before becoming encumbered increase by 1.", "Both your Bulk limit and the Bulk you can carry before becoming encumbered increase by 2.", "Both your Bulk limit and the Bulk you can carry before becoming encumbered increase by 3."),
        rules: (tier) => [
            { key: "ActiveEffectLike", mode: "add", path: "inventory.bulk.maxAddend", value: tier },
            { key: "ActiveEffectLike", mode: "add", path: "inventory.bulk.encumberedAfterAddend", value: tier },
        ] },
    { id: "gravity-core-b", set: "gravity", slot: "core", name: "Gravity Skip",
        tiers: by("You gain a +1 item bonus to Athletics checks to High Jump and Long Jump.", "You gain a +2 item bonus to Athletics checks to High Jump and Long Jump, and you can do either without Striding first.", "You gain a +3 item bonus to Athletics checks to High Jump and Long Jump, you can do either without Striding first, and you jump 10 feet farther."),
        rules: bonus("athletics", [{ or: ["action:high-jump", "action:long-jump"] }], "Gravity Skip") },
];
