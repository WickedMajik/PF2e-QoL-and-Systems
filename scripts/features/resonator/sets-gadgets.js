/**
 * Resonator sets, batch 2: Chemist and Communication. Same shape as the other sets (see sets-utility.js).
 * Chemist works on its own: its ability brews a basic alchemical item (brew-rules.js, brew.js) and nothing else in the module is needed.
 * Communication is narrative: its components are small utilities written as text, with no extra windows.
 */
import { bonus, by, LEVEL_SCALE } from "./helpers.js";
import { BREW_ITEMS } from "./brew-rules.js";

const level = LEVEL_SCALE;
const names = (list) => list.map((i) => i.name).join(", ");

export const GADGET_SETS = [
    {
        id: "chemist", name: "Chemist", theme: "Alchemy: brewing, bombs, and surviving your own experiments.",
        icon: "fa-solid fa-flask", color: "#b6e24f", img: "icons/svg/acid.svg",
        ability: {
            name: "Quick Brew", actions: 1, frequency: { max: 1, per: "day" },
            effect: (pieces) => `You brew one alchemical item of your choice. It appears in your inventory and crumbles to dust at the start of your next turn (or after 1 minute outside combat) if it is still there. The choices are: ${names(BREW_ITEMS[pieces >= 3 ? 3 : 2])}.${pieces >= 3 ? " With three components you brew the next tier of these items." : ""}`,
        },
    },
    {
        id: "communication", name: "Communication", theme: "Signals, recordings, and keeping the party in touch.",
        icon: "fa-solid fa-tower-broadcast", color: "#3fc7e8", img: "icons/svg/sound.svg",
        ability: {
            name: "Voice Link", passive: true,
            effect: (pieces) => pieces >= 3
                ? "You can speak with other Resonator wearers within 10 miles, and hear their replies, as if you were next to each other. You also know whether each of them is unharmed, hurt, or dying. Talking takes no action, and you choose whom you speak to."
                : "You can speak with other Resonator wearers within 1 mile, and hear their replies, as if you were next to each other. Talking takes no action, and you choose whom you speak to.",
        },
    },
];

export const GADGET_COMPONENTS = [
    /* Chemist */
    { id: "chemist-lens-a", set: "chemist", slot: "lens", name: "Reagent Scanner",
        tiers: by("You gain a +1 item bonus to Crafting checks to Identify Alchemy.", "You gain a +2 item bonus to Crafting checks to Identify Alchemy.", "You gain a +3 item bonus to Crafting checks to Identify Alchemy."),
        rules: bonus("crafting", ["action:identify-alchemy"], "Reagent Scanner") },
    { id: "chemist-lens-b", set: "chemist", slot: "lens", name: "Volatile Splash",
        tiers: by("The splash damage of your alchemical bombs increases by 1.", "The splash damage of your alchemical bombs increases by 2.", "The splash damage of your alchemical bombs increases by 3."),
        notes: "Add the extra splash damage yourself when you roll it." },
    { id: "chemist-regulator-a", set: "chemist", slot: "regulator", name: "Acid Skin",
        tiers: by("Gain resistance 2 to acid damage.", "Gain resistance 4 to acid damage.", "Gain resistance 6 to acid damage."),
        rules: (tier) => [{ key: "Resistance", type: "acid", value: tier * 2 }] },
    { id: "chemist-regulator-b", set: "chemist", slot: "regulator", name: "Elixir Metabolism",
        tiers: by(...level.words.map((w) => `When you drink an alchemical elixir, you gain temporary Hit Points equal to ${w}.`)),
        notes: "The temporary Hit Points last 1 minute and do not stack with other temporary Hit Points. Apply the effect \"Elixir Metabolism\" from the Dig Finds compendium when you drink the elixir (your GM can also apply it)." },
    { id: "chemist-core-a", set: "chemist", slot: "core", name: "Alchemist's Eye",
        tiers: by("You gain a +1 item bonus to Crafting checks to Craft alchemical items.", "You gain a +2 item bonus to Crafting checks to Craft alchemical items.", "You gain a +3 item bonus to Crafting checks to Craft alchemical items."),
        notes: "Switch on the toggle on the Resonator while you craft alchemical items.",
        toggles: ["craftAlchemical"], rules: bonus("crafting", ["wm-craft-alchemical"], "Alchemist's Eye") },
    { id: "chemist-core-b", set: "chemist", slot: "core", name: "Stable Brew",
        tiers: by("The duration of the alchemical elixirs and tonics you use increases by 25%.", "The duration of the alchemical elixirs and tonics you use increases by 50%.", "The duration of the alchemical elixirs and tonics you use doubles."),
        notes: "It applies to elixirs (mutagens included) and tonics that you drink or give to someone else; round the new duration down." },

    /* Communication */
    { id: "communication-lens-a", set: "communication", slot: "lens", name: "Imager",
        tiers: by("As 1 action you can capture a still image of what you are looking at, in black and white. You can hold up to 5 images.", "As 1 action you can capture a still image of what you are looking at, in colour. You can hold up to 10 images.", "As 1 action you can capture a still image or a clip of up to 6 seconds of what you are looking at, in colour. You can hold up to 20 images or clips."),
        notes: "The images are for roleplay: show them to your friends at the table or ask your GM to describe what they show. They fade when you capture more than the Resonator can hold." },
    { id: "communication-lens-b", set: "communication", slot: "lens", name: "Spotter",
        tiers: by("You gain a +1 item bonus to Perception checks to Seek.", "You gain a +2 item bonus to Perception checks to Seek.", "You gain a +3 item bonus to Perception checks to Seek."),
        notes: "Switch on the toggle on the Resonator before you Seek.",
        toggles: ["seeking"], rules: bonus("perception", ["wm-seeking"], "Spotter") },
    { id: "communication-regulator-a", set: "communication", slot: "regulator", name: "Echo Dampener",
        tiers: by("Gain resistance 2 to sonic damage.", "Gain resistance 4 to sonic damage.", "Gain resistance 6 to sonic damage."),
        rules: (tier) => [{ key: "Resistance", type: "sonic", value: tier * 2 }] },
    { id: "communication-regulator-b", set: "communication", slot: "regulator", name: "Distress Beacon",
        tiers: by("When you fall unconscious, the Resonator calls for help: other Resonator wearers within 1 mile learn that you are in trouble and in which direction.", "When you fall unconscious, the Resonator calls for help: other Resonator wearers within 10 miles learn that you are in trouble and in which direction.", "When you fall unconscious, the Resonator calls for help: other Resonator wearers within 100 miles learn that you are in trouble and in which direction."),
        notes: "The signal gives direction, not an exact place, and does not cross the planes." },
    { id: "communication-core-a", set: "communication", slot: "core", name: "Waypoint",
        tiers: by("You can mark 1 location you have visited. Other Resonator wearers within 1 mile know its direction and distance.", "You can mark up to 3 locations you have visited. Other Resonator wearers within 10 miles know their direction and distance.", "You can mark up to 5 locations you have visited. Other Resonator wearers within 100 miles know their direction and distance."),
        notes: "Marking or clearing a waypoint takes 1 action. A new waypoint replaces the oldest one when all are used." },
    { id: "communication-core-b", set: "communication", slot: "core", name: "Recorder",
        tiers: by("You can record up to 1 minute of sound and play it back later. You can keep 1 recording.", "You can record up to 10 minutes of sound and play it back later. You can keep up to 3 recordings.", "You can record up to 1 hour of sound and play it back later. You can keep up to 10 recordings."),
        notes: "Starting or stopping a recording takes 1 action. A new recording replaces the oldest one when the Resonator is full." },
];
