/**
 * Starter item catalog spanning melee weapons, shields, ADOM/Caves of Qud
 * armor/utility slots, ranged gear, and finger rings—including trade-off
 * bonuses and detriments.
 */

let nextItemInstanceId = 1;

export const ITEM_TIERS = Object.freeze({
    WEAK: "weak",
    BASIC: "basic",
    QUALITY: "quality",
});

export const ITEM_DEFINITIONS = Object.freeze({
    rusty_shortsword: {
        id: "rusty_shortsword",
        name: "Rusty Shortsword",
        description: "A pitted iron blade suited for close quarters.",
        slotType: "hand",
        handCategory: "weapon",
        tier: ITEM_TIERS.BASIC,
        glyph: "/",
        color: "#c8d0d8",
        weight: 3,
        strengthReq: 0,
        damageDice: { count: 1, sides: 6, bonus: 0 },
        modifiers: [{ stat: "toHit", mode: "add", value: 1 }],
    },
    cracked_club: {
        id: "cracked_club",
        name: "Cracked Club",
        description: "A splintered wooden cudgel. Heavy swings feel clumsy.",
        slotType: "hand",
        handCategory: "weapon",
        tier: ITEM_TIERS.WEAK,
        glyph: "/",
        color: "#9a744f",
        weight: 3,
        strengthReq: 0,
        damageDice: { count: 1, sides: 4, bonus: 1 },
        modifiers: [{ stat: "toHit", mode: "add", value: -1 }],
    },
    goblin_shiv: {
        id: "goblin_shiv",
        name: "Goblin Shiv",
        description: "A jagged scrap dagger that finds gaps easily.",
        slotType: "hand",
        handCategory: "weapon",
        tier: ITEM_TIERS.WEAK,
        glyph: "/",
        color: "#a7b4c2",
        weight: 1,
        strengthReq: 0,
        damageDice: { count: 1, sides: 4, bonus: 0 },
        modifiers: [{ stat: "toHit", mode: "add", value: 2 }],
    },
    heavy_iron_cleaver: {
        id: "heavy_iron_cleaver",
        name: "Heavy Iron Cleaver",
        description: "Brutal choppy blade that slows your footwork.",
        slotType: "hand",
        handCategory: "weapon",
        tier: ITEM_TIERS.QUALITY,
        glyph: "/",
        color: "#e2e6eb",
        weight: 6,
        strengthReq: 3,
        damageDice: { count: 1, sides: 8, bonus: 1 },
        modifiers: [{ stat: "evasion", mode: "add", value: -2 }],
    },
    wooden_buckler: {
        id: "wooden_buckler",
        name: "Wooden Buckler",
        description: "Versatile shield (2x effects in Main Hand, 1x in Off Hand).",
        slotType: "hand",
        handCategory: "shield",
        tier: ITEM_TIERS.BASIC,
        glyph: "[",
        color: "#b08250",
        weight: 2.5,
        strengthReq: 0,
        modifiers: [
            { stat: "flatArmor", mode: "add", value: 1 },
            { stat: "percentArmor", mode: "add", value: 5 },
            { stat: "toHit", mode: "add", value: -1 },
        ],
    },
    tattered_tunic: {
        id: "tattered_tunic",
        name: "Tattered Tunic",
        description: "Worn cloth stitched with boiled leather scraps.",
        slotType: "body",
        tier: ITEM_TIERS.WEAK,
        glyph: "[",
        color: "#8f7a62",
        weight: 2.5,
        strengthReq: 0,
        modifiers: [{ stat: "flatArmor", mode: "add", value: 1 }],
    },
    spiked_iron_cuirass: {
        id: "spiked_iron_cuirass",
        name: "Spiked Iron Cuirass",
        description: "Thick iron plating that absorbs flat hits but cracks under heavy blows.",
        slotType: "body",
        tier: ITEM_TIERS.QUALITY,
        glyph: "[",
        color: "#b8c0cc",
        weight: 8,
        strengthReq: 2,
        modifiers: [
            { stat: "flatArmor", mode: "add", value: 4 },
            { stat: "percentArmor", mode: "add", value: -10 },
        ],
    },
    leather_cap: {
        id: "leather_cap",
        name: "Leather Cap",
        description: "A simple skullcap.",
        slotType: "head",
        tier: ITEM_TIERS.WEAK,
        glyph: "[",
        color: "#9d6e43",
        weight: 1,
        strengthReq: 0,
        modifiers: [{ stat: "flatArmor", mode: "add", value: 1 }],
    },
    copper_goggles: {
        id: "copper_goggles",
        name: "Copper Goggles",
        description: "Narrow lenses sharpen aim at the expense of peripheral dodge.",
        slotType: "face",
        tier: ITEM_TIERS.BASIC,
        glyph: "[",
        color: "#d48f56",
        weight: 0.5,
        strengthReq: 0,
        modifiers: [
            { stat: "toHit", mode: "add", value: 2 },
            { stat: "evasion", mode: "add", value: -1 },
        ],
    },
    padded_cloak: {
        id: "padded_cloak",
        name: "Padded Cloak",
        description: "Layered traveler cloak softening heavy strikes.",
        slotType: "back",
        tier: ITEM_TIERS.BASIC,
        glyph: "[",
        color: "#5f7a64",
        weight: 1.5,
        strengthReq: 0,
        modifiers: [{ stat: "percentArmor", mode: "add", value: 6 }],
    },
    leather_gloves: {
        id: "leather_gloves",
        name: "Leather Gloves",
        description: "Supple gauntlets aiding grip and light protection.",
        slotType: "gloves",
        tier: ITEM_TIERS.BASIC,
        glyph: "[",
        color: "#9a6c40",
        weight: 0.8,
        strengthReq: 0,
        modifiers: [
            { stat: "flatArmor", mode: "add", value: 1 },
            { stat: "toHit", mode: "add", value: 1 },
        ],
    },
    bracers_of_warding: {
        id: "bracers_of_warding",
        name: "Bracers of Warding",
        description: "Runed wristguards converting flat padding into % deflection.",
        slotType: "bracers",
        tier: ITEM_TIERS.QUALITY,
        glyph: "~",
        color: "#69b8e6",
        weight: 1,
        strengthReq: 0,
        modifiers: [
            { stat: "percentArmor", mode: "add", value: 8 },
            { stat: "flatArmor", mode: "add", value: -1 },
        ],
    },
    raider_girdle: {
        id: "raider_girdle",
        name: "Raider Girdle",
        description: "Thick warbelt bracing your core while clouding focus.",
        slotType: "girdle",
        tier: ITEM_TIERS.BASIC,
        glyph: "[",
        color: "#a85c3a",
        weight: 1.5,
        strengthReq: 0,
        modifiers: [
            { stat: "strength", mode: "add", value: 1 },
            { stat: "willpower", mode: "add", value: -1 },
        ],
    },
    patched_boots: {
        id: "patched_boots",
        name: "Patched Boots",
        description: "Sturdy stitched boots.",
        slotType: "boots",
        tier: ITEM_TIERS.WEAK,
        glyph: "[",
        color: "#805c3c",
        weight: 1.5,
        strengthReq: 0,
        modifiers: [{ stat: "flatArmor", mode: "add", value: 1 }],
    },
    shortbow: {
        id: "shortbow",
        name: "Shortbow",
        description: "Ready in your missile slot for future ranged combat.",
        slotType: "missileWeapon",
        tier: ITEM_TIERS.BASIC,
        glyph: "{",
        color: "#c79a63",
        weight: 2,
        strengthReq: 0,
        modifiers: [{ stat: "toHit", mode: "add", value: 1 }],
    },
    wooden_arrows: {
        id: "wooden_arrows",
        name: "Bundle of Arrows",
        description: "Fletched shafts kept in the ammunition slot.",
        slotType: "ammunition",
        tier: ITEM_TIERS.BASIC,
        glyph: "/",
        color: "#c8a472",
        weight: 1,
        strengthReq: 0,
        modifiers: [],
    },
    throwing_knife: {
        id: "throwing_knife",
        name: "Throwing Knife",
        description: "Balanced steel blade kept in your thrown weapon slot.",
        slotType: "thrownWeapon",
        tier: ITEM_TIERS.BASIC,
        glyph: ")",
        color: "#d5dce6",
        weight: 0.5,
        strengthReq: 0,
        modifiers: [],
    },
    brass_lantern: {
        id: "brass_lantern",
        name: "Brass Lantern",
        description: "Reliable utility tool clipped to your kit.",
        slotType: "tool",
        tier: ITEM_TIERS.BASIC,
        glyph: "]",
        color: "#e6c35c",
        weight: 1.5,
        strengthReq: 0,
        modifiers: [],
    },
    copper_strength_ring: {
        id: "copper_strength_ring",
        name: "Copper Ring of Might",
        description: "Grants raw Strength, tightening joints at a cost to Dexterity.",
        slotType: "ring",
        tier: ITEM_TIERS.BASIC,
        glyph: "=",
        color: "#d98a4e",
        weight: 0.2,
        strengthReq: 0,
        modifiers: [
            { stat: "strength", mode: "add", value: 1 },
            { stat: "evasion", mode: "add", value: -1 },
        ],
    },
    nimble_silver_ring: {
        id: "nimble_silver_ring",
        name: "Nimble Silver Ring",
        description: "Sharpens reflexes and evasion while thinning your physical guard.",
        slotType: "ring",
        tier: ITEM_TIERS.QUALITY,
        glyph: "=",
        color: "#d6e2f0",
        weight: 0.2,
        strengthReq: 0,
        modifiers: [
            { stat: "evasion", mode: "add", value: 2 },
            { stat: "flatArmor", mode: "add", value: -1 },
        ],
    },
});

export const STARTER_PLAYER_LOADOUT = Object.freeze({
    equipped: Object.freeze([
        { slotId: "mainHand", itemId: "rusty_shortsword" },
        { slotId: "ringLeftIndex", itemId: "copper_strength_ring" },
        { slotId: "ringRightIndex", itemId: "nimble_silver_ring" },
    ]),
    backpack: Object.freeze(["spiked_iron_cuirass", "wooden_buckler"]),
});

/** Creates a cloned item instance from `ITEM_DEFINITIONS`. */
export function createItemInstance(itemId) {
    const def = ITEM_DEFINITIONS[itemId];
    if (!def) {
        throw new Error(`Unknown item definition: ${itemId}`);
    }

    return {
        instanceId: nextItemInstanceId++,
        itemId: def.id,
        name: def.name,
        description: def.description,
        slotType: def.slotType,
        handCategory: def.handCategory ?? null,
        tier: def.tier,
        glyph: def.glyph,
        color: def.color,
        weight: def.weight,
        strengthReq: def.strengthReq ?? 0,
        damageDice: def.damageDice ? { ...def.damageDice } : null,
        modifiers: (def.modifiers ?? []).map((mod) => ({ ...mod })),
    };
}

/** Formats an item's bonuses, detriments, and damage dice into a compact string. */
export function formatItemSummary(item) {
    const parts = [];
    if (item.damageDice) {
        const bonus =
            item.damageDice.bonus > 0
                ? `+${item.damageDice.bonus}`
                : item.damageDice.bonus < 0
                  ? `${item.damageDice.bonus}`
                  : "";
        parts.push(`${item.damageDice.count}d${item.damageDice.sides}${bonus}`);
    }

    for (const mod of item.modifiers ?? []) {
        const sign = mod.value > 0 ? "+" : "";
        const unit = mod.stat === "percentArmor" ? "%" : "";
        const statLabel = mod.stat
            .replace(/([A-Z])/g, " $1")
            .replace(/^./, (c) => c.toUpperCase());
        parts.push(`${sign}${mod.value}${unit} ${statLabel}`);
    }

    if ((item.strengthReq ?? 0) > 0) {
        parts.push(`Req STR ${item.strengthReq}`);
    }

    return parts.join(" · ");
}
