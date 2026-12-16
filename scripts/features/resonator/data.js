/**
 * Resonator content. Pure data: no Foundry globals, so it can be tested with node.
 * Every set has two components per slot, three tiers each, and a resonance ability that unlocks at 2 matching pieces and
 * improves at 3. The first four sets (Adaptation, Illusion, Shadow, Weave) are below; newer sets live in their own
 * files (sets-*.js) and are added to SETS and COMPONENTS at the end of the lists.
 *
 * A component's `rules(tier)` returns PF2e rule elements that are put on the device item. Conditions ("in darkness")
 * become toggles (RollOption) that the player switches on the sheet. Everything that cannot be a rule is text,
 * and `action(tier)` gives an action item that is added to the character while the component is installed.
 */
import { bonus, by, heal } from "./helpers.js";
import { UTILITY_COMPONENTS, UTILITY_SETS } from "./sets-utility.js";
import { GADGET_COMPONENTS, GADGET_SETS } from "./sets-gadgets.js";

export const SLOTS = ["lens", "regulator", "core"];
export const SLOT_ICON = { lens: "fa-solid fa-bullseye", regulator: "fa-solid fa-shield-halved", core: "fa-solid fa-atom" };
export const SLOT_ROLE = { lens: "Offense", regulator: "Defense", core: "Utility" };
export const ROMAN = { 1: "I", 2: "II", 3: "III" };

/** Tier by character level: 1-7, 8-14, 15+ */
export const tierForLevel = (level) => (level < 8 ? 1 : level < 15 ? 2 : 3);
/** A dig can find any tier up to the one the party's level allows; higher tiers are rarer, lower tiers never leave the pool */
export const TIER_WEIGHTS = { 1: 60, 2: 30, 3: 15 };
export function rollTier(level, rng = Math.random) {
    const max = tierForLevel(level ?? 1);
    const options = [1, 2, 3].filter((t) => t <= max);
    let roll = rng() * options.reduce((s, t) => s + TIER_WEIGHTS[t], 0);
    for (const t of options) { roll -= TIER_WEIGHTS[t]; if (roll < 0) return t; }
    return 1;
}
export const rankForLevel = tierForLevel; // old name

/** Toggles the player can switch on for conditions */
export const TOGGLES = {
    dim: { option: "wm-dim-light", label: "Resonator: I am in dim light or darkness" },
    dark: { option: "wm-darkness", label: "Resonator: I am in darkness" },
    targetDim: { option: "wm-target-dim-light", label: "Resonator: my target is in dim light or darkness" },
    illusionPerformance: { option: "wm-illusion-performance", label: "Resonator: my performance uses visual or auditory illusions" },
    aiding: { option: "wm-aiding", label: "Resonator: I am rolling to Aid an ally" },
    hazard: { option: "wm-hazard", label: "Resonator: I am facing a trap or hazard" },
    craftAlchemical: { option: "wm-craft-alchemical", label: "Resonator: I am crafting alchemical items" },
    seeking: { option: "wm-seeking", label: "Resonator: I am rolling to Seek" },
};


/* ---------- sets ---------- */

const CORE_SETS = [
    {
        id: "adaptation", name: "Adaptation", theme: "Environmental survival, physical resilience, and adaptation to unfamiliar surroundings.",
        icon: "fa-solid fa-dna", color: "#6fd36f", img: "icons/svg/regen.svg",
        ability: {
            name: "Adapt", actions: "reaction", frequency: { max: 1, per: "day" },
            trigger: "You take acid, cold, electricity, fire, or sonic damage.",
            effect: (pieces) => `Your body rapidly adapts to the damage. You gain resistance ${pieces >= 3 ? 10 : 5} to the triggering damage type for 1 minute. If the triggering effect deals multiple damage types, choose one of those types. The triggering damage is already dealt when you adapt; the resistance applies to subsequent damage for the duration.`,
        },
    },
    {
        id: "illusion", name: "Illusion", theme: "Deception, false appearances, misdirection, and manipulation of perception.",
        icon: "fa-solid fa-wand-magic-sparkles", color: "#c58bff", img: "icons/svg/eye.svg",
        ability: {
            name: "Afterimage", actions: 2, frequency: { max: 1, per: "PT1M" },
            effect: (pieces) => `You create a static illusory copy of yourself in your current space and become invisible. The invisibility lasts until the start of your next turn or until you use a hostile action. The illusory copy remains until the invisibility granted by this ability ends. The copy is an illusion, not a creature; it is static and does not move or interact with objects.${pieces >= 3 ? " You can Sneak at your full Speed as part of activating Afterimage. This Sneak is included in the activity's 2-action cost." : ""}`,
        },
    },
    {
        id: "shadow", name: "Shadow", theme: "Stealth, mobility, defense, and manipulation of darkness.",
        icon: "fa-solid fa-moon", color: "#8d86d9", img: "icons/svg/blind.svg",
        ability: {
            name: "Slip Between", actions: "reaction", frequency: { max: 1, per: "PT10M" },
            trigger: "A creature misses you with an attack.",
            effect: (pieces) => `You can Step up to 10 feet into an area of dim light or darkness.${pieces >= 3 ? " You may Hide as part of this reaction." : ""}`,
        },
    },
    {
        id: "weave", name: "Weave", theme: "Spellcasting, magical awareness, counteracting magic, and manipulating the flow of spells.",
        icon: "fa-solid fa-circle-nodes", color: "#ffcf5c", img: "icons/svg/magic-swirl.svg",
        ability: {
            name: "Resonate the Weave", actions: "free", frequency: { max: 1, per: "day" },
            trigger: "You Cast a Spell from a spell slot. The spell must normally target exactly one creature; cantrips and focus spells are ineligible.",
            effect: (pieces) => `Expend an additional spell slot of the same rank or higher to have the spell affect one additional valid target within the spell's range. Resolve the spell separately for each target, including separate saving throws or spell attack rolls. The additional spell slot is expended when you use this ability, regardless of the spell's outcome.${pieces >= 3 ? " You can expend one additional spell slot of the same rank or higher to have the spell affect one further additional valid target within range. Each additional target is resolved separately." : ""}`,
        },
    },
];
export const SETS = [...CORE_SETS, ...UTILITY_SETS, ...GADGET_SETS];
export const setById = (id) => SETS.find((s) => s.id === id);

/* ---------- components ---------- */

const CORE_COMPONENTS = [
    /* Adaptation */
    { id: "adaptation-lens-a", set: "adaptation", slot: "lens", name: "Preserving",
        tiers: by("Gain resistance 2 to persistent damage.", "Gain resistance 4 to persistent damage.", "Gain resistance 6 to persistent damage."),
        rules: (tier) => [{ key: "Resistance", type: "persistent-damage", value: tier * 2 }] },
    { id: "adaptation-lens-b", set: "adaptation", slot: "lens", name: "Antitoxin",
        tiers: by("Gain a +1 item bonus to saving throws against diseases and poisons.", "Gain a +2 item bonus to saving throws against diseases and poisons.", "Gain a +3 item bonus to saving throws against diseases and poisons."),
        rules: bonus("saving-throw", [{ or: ["item:trait:disease", "item:trait:poison"] }], "Antitoxin") },
    { id: "adaptation-regulator-a", set: "adaptation", slot: "regulator", name: "Thermal Adaptation",
        tiers: by("Ignore the effects of severe environmental heat and cold.", "Ignore the effects of extreme environmental heat and cold.", "Ignore the effects of incredible environmental heat and cold."),
        notes: "This protects against environmental temperature effects, not direct fire or cold damage." },
    { id: "adaptation-regulator-b", set: "adaptation", slot: "regulator", name: "Recovery",
        tiers: by("During 10 minutes of uninterrupted rest, recover additional HP equal to half your character level (minimum 1).", "During 10 minutes of uninterrupted rest, recover additional HP equal to your character level (minimum 1).", "During 10 minutes of uninterrupted rest, recover additional HP equal to your character level + your Constitution modifier (minimum 1)."),
        notes: "You must spend the entire 10-minute period resting and cannot perform other activities during it.",
        action: (tier) => ({ name: "Resonator Recovery", actions: "10 minutes", text: `You rest for 10 minutes without doing anything else and recover ${heal(tier === 1 ? "max(1,floor(@actor.level/2))" : tier === 2 ? "max(1,@actor.level)" : "max(1,@actor.level+@actor.abilities.con.mod)")} additional Hit Points.` }) },
    { id: "adaptation-core-a", set: "adaptation", slot: "core", name: "Aquatic Adaptation",
        tiers: by("Gain the effects of Water Breathing (rank 2).", "Gain the effects of Water Breathing (rank 3).", "Gain the effects of Water Breathing (rank 3) and Feet to Fins (rank 1).") },
    { id: "adaptation-core-b", set: "adaptation", slot: "core", name: "Enhanced Vision",
        tiers: by("Gain low-light vision.", "Gain darkvision.", "Gain greater darkvision."),
        rules: (tier) => [{ key: "Sense", selector: ["low-light-vision", "darkvision", "greater-darkvision"][tier - 1] }] },

    /* Illusion */
    { id: "illusion-lens-a", set: "illusion", slot: "lens", name: "Convincing Deception",
        tiers: by("You gain a +1 item bonus to Deception checks to Impersonate.", "You gain a +2 item bonus to Deception checks to Impersonate.", "You gain a +3 item bonus to Deception checks to Impersonate."),
        rules: bonus("deception", ["action:impersonate"], "Convincing Deception") },
    { id: "illusion-lens-b", set: "illusion", slot: "lens", name: "Illusory Performance",
        tiers: by("You gain a +1 item bonus to Performance checks when using visual or auditory illusions as part of your performance.", "You gain a +2 item bonus to Performance checks when using visual or auditory illusions as part of your performance.", "You gain a +3 item bonus to Performance checks when using visual or auditory illusions as part of your performance."),
        toggles: ["illusionPerformance"], rules: bonus("performance", ["wm-illusion-performance"], "Illusory Performance") },
    { id: "illusion-regulator-a", set: "illusion", slot: "regulator", name: "Concealed Engagement",
        tiers: by("After you roll initiative, you become concealed until the start of your first turn.", "After you roll initiative, you become concealed until the end of your first turn.", "After you roll initiative, you become concealed until the end of your second turn."),
        notes: "This concealment represents a visual distortion, similar to the effect of Blur. You cannot use this concealment to Hide or Sneak.",
        action: (tier) => ({ name: "Concealed Engagement", actions: "free", text: `After you roll initiative, you become concealed until the ${["start of your first turn", "end of your first turn", "end of your second turn"][tier - 1]}. This is a visual distortion, similar to Blur; you cannot use it to Hide or Sneak.`, trigger: "You roll initiative." }) },
    { id: "illusion-regulator-b", set: "illusion", slot: "regulator", name: "Unclouded Mind",
        tiers: by("You gain a +1 item bonus to Will saves against illusion effects.", "You gain a +2 item bonus to Will saves against illusion effects.", "You gain a +3 item bonus to Will saves against illusion effects."),
        rules: bonus("will", ["item:trait:illusion"], "Unclouded Mind") },
    { id: "illusion-core-a", set: "illusion", slot: "core", name: "Figment",
        tiers: by("When you Cast the Figment cantrip, you can create up to two separate illusory effects simultaneously.", "When you Cast the Figment cantrip, you can create up to three separate illusory effects simultaneously.", "When you Cast the Figment cantrip, you can create up to four separate illusory effects simultaneously."),
        notes: "You gain Figment as an innate Arcane cantrip. Each effect must follow the normal limitations of the cantrip, and the additional effects do not expand its range or otherwise change its restrictions." },
    { id: "illusion-core-b", set: "illusion", slot: "core", name: "Illusory Disguise",
        tiers: by("You can Cast Illusory Disguise as a 1st-rank innate Arcane spell once per day.", "You can Cast Illusory Disguise as a 3rd-rank innate Arcane spell once per day.", "You can Cast Illusory Disguise as a 4th-rank innate Arcane spell once per day.") },

    /* Shadow */
    { id: "shadow-lens-a", set: "shadow", slot: "lens", name: "Fading Outline",
        tiers: by("+1 item bonus to Stealth checks to Hide while in dim light or darkness.", "+2 item bonus to Stealth checks to Hide while in dim light or darkness.", "+3 item bonus to Stealth checks to Hide while in dim light or darkness."),
        toggles: ["dim"], rules: bonus("stealth", ["action:hide", "wm-dim-light"], "Fading Outline") },
    { id: "shadow-lens-b", set: "shadow", slot: "lens", name: "Silent Passage",
        tiers: by("+1 item bonus to Stealth checks to Sneak while in dim light or darkness.", "+2 item bonus to Stealth checks to Sneak while in dim light or darkness.", "+3 item bonus to Stealth checks to Sneak while in dim light or darkness."),
        toggles: ["dim"], rules: bonus("stealth", ["action:sneak", "wm-dim-light"], "Silent Passage") },
    { id: "shadow-regulator-a", set: "shadow", slot: "regulator", name: "Shadow Coat",
        tiers: by("While in dim light or darkness, gain resistance 2 to physical damage.", "While in dim light or darkness, gain resistance 4 to physical damage.", "While in dim light or darkness, gain resistance 6 to physical damage."),
        notes: "Applies to bludgeoning, piercing, and slashing damage. The lighting condition must be met when the damage is taken.",
        toggles: ["dim"], rules: (tier) => [{ key: "Resistance", type: "physical", value: tier * 2, predicate: ["wm-dim-light"] }] },
    { id: "shadow-regulator-b", set: "shadow", slot: "regulator", name: "Shadow Protection",
        tiers: by("At the start of your turn, if you are in dim light or darkness, gain 2 temporary Hit Points.", "At the start of your turn, if you are in dim light or darkness, gain 3 temporary Hit Points.", "At the start of your turn, if you are in dim light or darkness, gain 4 temporary Hit Points."),
        notes: "These temporary Hit Points last until the start of your next turn and do not accumulate; gaining new temporary Hit Points replaces the previous amount.",
        action: (tier) => ({ name: "Shadow Protection", actions: "free", text: `If you are in dim light or darkness, you gain ${tier + 1} temporary Hit Points until the start of your next turn. They replace any earlier temporary Hit Points from this ability.`, trigger: "Your turn starts." }) },
    { id: "shadow-core-a", set: "shadow", slot: "core", name: "Shadow Steps",
        tiers: by("While in darkness, you can Step up to 5 feet as a free action once per turn.", "While in darkness, you can Step up to 10 feet as a free action once per turn.", "While in darkness, you can Step up to 15 feet as a free action once per turn."),
        toggles: ["dark"],
        action: (tier) => ({ name: "Shadow Steps", actions: "free", text: `While you are in darkness, you Step up to ${tier * 5} feet. You can do this once per turn.`, frequency: { max: 1, per: "turn" } }) },
    { id: "shadow-core-b", set: "shadow", slot: "core", name: "Grasping Shadows",
        tiers: by("While you and your target are both in dim light or darkness, you gain a +1 item bonus to Athletics checks to Grapple, Shove, Trip, or Disarm that target.", "While you and your target are both in dim light or darkness, you gain a +2 item bonus to Athletics checks to Grapple, Shove, Trip, or Disarm that target.", "While you and your target are both in dim light or darkness, you gain a +3 item bonus to Athletics checks to Grapple, Shove, Trip, or Disarm that target."),
        toggles: ["dim", "targetDim"], rules: bonus("athletics", [{ or: ["action:grapple", "action:shove", "action:trip", "action:disarm"] }, "wm-dim-light", "wm-target-dim-light"], "Grasping Shadows") },

    /* Weave */
    { id: "weave-lens-a", set: "weave", slot: "lens", name: "Counterweave",
        tiers: by("+1 item bonus to counteract checks.", "+2 item bonus to counteract checks.", "+3 item bonus to counteract checks."),
        notes: "Add the bonus to your counteract checks yourself." },
    { id: "weave-lens-b", set: "weave", slot: "lens", name: "Magical Knowledge",
        tiers: by("+1 item bonus to skill checks to Learn a Spell.", "+2 item bonus to skill checks to Learn a Spell.", "+3 item bonus to skill checks to Learn a Spell."),
        notes: "Use the skill associated with the spell's magical tradition.",
        rules: bonus(["arcana", "nature", "occultism", "religion"], ["action:learn-a-spell"], "Magical Knowledge") },
    { id: "weave-regulator-a", set: "weave", slot: "regulator", name: "Shared Focus",
        tiers: by("When you Refocus, you can include 1 ally within 30 feet.", "When you Refocus, you can include up to 2 allies within 30 feet.", "When you Refocus, you can include up to 3 allies within 30 feet."),
        notes: "Each chosen ally Refocuses as part of the same 10-minute activity and must meet all normal requirements for Refocusing, including having spent a Focus Point since their previous Refocus. Allies follow all normal rules for Refocus; this benefit lets them participate without needing to spend their own separate 10-minute activity." },
    { id: "weave-regulator-b", set: "weave", slot: "regulator", name: "Critical Recovery",
        tiers: by("When a creature critically succeeds at a saving throw against a spell you cast, after the spell resolves, you recover Hit Points equal to half the spell's rank (minimum 1).", "When a creature critically succeeds at a saving throw against a spell you cast, after the spell resolves, you recover Hit Points equal to the spell's rank.", "When a creature critically succeeds at a saving throw against a spell you cast, after the spell resolves, you recover Hit Points equal to the spell's rank plus half your level."),
        notes: "You recover Hit Points only once per spell cast, regardless of how many creatures critically succeed at their saves. No frequency limit." },
    { id: "weave-core-a", set: "weave", slot: "core", name: "Magical Awareness",
        tiers: by("The Resonator warns you when a creature within 15 feet begins casting a spell.", "The Resonator warns you when a creature within 25 feet begins casting a spell.", "The Resonator warns you when a creature within 40 feet begins casting a spell."),
        notes: "This warning does not identify the caster, spell, or location. It detects the act of casting, not ongoing magical effects. You must be conscious to receive the warning." },
    { id: "weave-core-b", set: "weave", slot: "core", name: "Spell Potency",
        tiers: by("When you attempt a counteract check using a spell, treat the spell's rank as 1 higher.", "When you attempt a counteract check using a spell, treat the spell's rank as 2 higher.", "When you attempt a counteract check using a spell, treat the spell's rank as 3 higher."),
        notes: "This only changes the spell's effective rank for the counteract check; it does not change the spell's rank for any other purpose." },
];

export const COMPONENTS = [...CORE_COMPONENTS, ...UTILITY_COMPONENTS, ...GADGET_COMPONENTS];
export const componentById = (id) => COMPONENTS.find((c) => c.id === id);
export const componentsOf = (setId, slot) => COMPONENTS.filter((c) => c.set === setId && (!slot || c.slot === slot));

/** "Preserving (I)": a component object is { id, cid, set, slot, rank } */
export const componentTitle = (c) => `${componentById(c.cid)?.name ?? c.cid} (${ROMAN[c.rank ?? 1]})`;

/** How an ability's cost is written: "◆", "◆◆", "Reaction", "Free action" */
export function costLabel(actions) {
    if (actions === "reaction") return "Reaction";
    if (actions === "free") return "Free action";
    if (typeof actions === "number") return "◆".repeat(actions);
    return String(actions);
}
