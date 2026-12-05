/**
 * Complete Skill Catalog, Multi-Field Tag Taxonomies, Pre-Indexed Search,
 * Subskill Links, and Level-Gated Skill Tiers.
 */

export const SKILL_TIERS = Object.freeze([1, 2, 3]);

/**
 * Tier unlock progression:
 * - Tier 1 unlocks at Level 1 (Character Creation + Lv 5 + Lv 10 = 3 Tier 1 opportunities).
 * - Tier 2 unlocks at Level 15 (4th skill point milestone).
 * - Tier 3 unlocks at Level 30; higher tiers scale every 15 levels.
 */
export function getMinLevelForTier(tier = 1) {
    if (!Number.isInteger(tier) || tier < 1) return 1;
    return tier === 1 ? 1 : (tier - 1) * 15;
}

export const SKILL_TAG_GROUPS = Object.freeze([
    {
        id: "tier",
        label: "Tier",
        options: [
            { id: "1", label: "Tier 1" },
            { id: "2", label: "Tier 2" },
            { id: "3", label: "Tier 3" },
        ],
    },
    {
        id: "mode",
        label: "Mode",
        options: [
            { id: "active", label: "Active" },
            { id: "passive", label: "Passive" },
            { id: "hybrid", label: "Hybrid" },
        ],
    },
    {
        id: "effect",
        label: "Effects",
        options: [
            { id: "defense", label: "Defense" },
            { id: "movement", label: "Movement" },
            { id: "damage", label: "Damage" },
            { id: "push", label: "Push" },
            { id: "crowd_control", label: "Crowd Control" },
            { id: "stun", label: "Stun" },
            { id: "damage_immunity", label: "Damage Immunity" },
            { id: "multi_step", label: "Multi-Step" },
            { id: "uninterruptible", label: "Uninterruptible" },
            { id: "stackable", label: "Stackable" },
            { id: "flat_armor", label: "Flat Armor" },
            { id: "min_damage_floor", label: "Min Damage Floor" },
            { id: "max_ap", label: "Max AP" },
            { id: "lifesteal", label: "Lifesteal" },
            { id: "subskill", label: "Subskill" },
        ],
    },
    {
        id: "resource",
        label: "Resource",
        options: [
            { id: "none", label: "None" },
            { id: "stamina", label: "Stamina" },
            { id: "mana", label: "Mana" },
            { id: "ap", label: "AP" },
        ],
    },
    {
        id: "attribute",
        label: "Attributes",
        options: [
            { id: "strength", label: "Strength" },
            { id: "constitution", label: "Constitution" },
            { id: "endurance", label: "Endurance" },
            { id: "toughness", label: "Toughness" },
            { id: "dexterity", label: "Dexterity" },
            { id: "intelligence", label: "Intelligence" },
            { id: "willpower", label: "Willpower" },
            { id: "charisma", label: "Charisma" },
            { id: "luck", label: "Luck" },
        ],
    },
    {
        id: "stat",
        label: "Stats",
        options: [
            { id: "maxHealth", label: "Max HP" },
            { id: "maxStamina", label: "Max Stamina" },
            { id: "maxMana", label: "Max Mana" },
            { id: "maximumAP", label: "Max AP" },
            { id: "speed", label: "Speed" },
            { id: "physicalDamage", label: "Physical Damage" },
            { id: "toHit", label: "Melee To-Hit" },
            { id: "evasion", label: "Evasion" },
            { id: "flatArmor", label: "Flat Armor" },
            { id: "percentArmor", label: "Percent Armor" },
            { id: "minDamageOnHit", label: "Min Damage Floor" },
            { id: "poisonResistance", label: "Poison Resist" },
            { id: "mentalResistance", label: "Mental Resist" },
            { id: "crowdControlResistance", label: "CC Resist" },
            { id: "instantDeathResistance", label: "Death Save" },
        ],
    },
]);

const RAW_SKILLS = [
    {
        id: "iron_skin",
        name: "Iron Skin",
        tier: 1,
        mode: "passive",
        effects: ["defense", "flat_armor", "min_damage_floor"],
        resource: "none",
        resourceCost: 0,
        attributes: ["toughness"],
        stats: ["minDamageOnHit", "flatArmor"],
        maxStacks: 1,
        parentSkillId: null,
        implemented: true,
        summary:
            "Removes the 1-damage chip floor so strong armor blocks weak hits for 0 damage.",
        fullDescription:
            "Normally, any attack that connects always deals at least 1 point of chip damage even through heavy armor. Iron Skin hardens your defense so armor mitigation caps incoming damage all the way down to 0 when your Flat and Percentage Armor exceed the blow.",
        advancedDetails: [
            "Sets minimum damage floor on incoming hits from 1 down to 0.",
            "Mitigation still applies Percentage Armor first, then subtracts Flat Armor.",
            "Always active passively once learned; costs no Stamina, Mana, or turn time.",
        ],
    },
    {
        id: "reinforced_plating",
        name: "Reinforced Plating",
        tier: 1,
        mode: "passive",
        effects: ["subskill", "defense", "flat_armor"],
        resource: "none",
        resourceCost: 0,
        attributes: [],
        stats: ["flatArmor"],
        maxStacks: 1,
        parentSkillId: "iron_skin",
        implemented: true,
        summary: "Subskill of Iron Skin: grants +2 extra Flat Armor.",
        fullDescription:
            "Builds on Iron Skin's defensive discipline, adding +2 extra Flat Armor on top of your gear and Toughness so more blows drop cleanly to 0 damage.",
        advancedDetails: [
            "Requires Iron Skin first; solely enhances Iron Skin's defensive armor threshold.",
            "Adds +2 Flat Armor directly to your derived defense.",
        ],
    },
    {
        id: "quick_reflexes",
        name: "Quick Reflexes",
        tier: 1,
        mode: "passive",
        effects: ["stackable", "max_ap"],
        resource: "none",
        resourceCost: 0,
        attributes: [],
        stats: ["maximumAP"],
        maxStacks: 4,
        parentSkillId: null,
        implemented: true,
        summary:
            "Increases Max AP by +5% additively per rank (stackable up to 4 times for 120% Max AP).",
        fullDescription:
            "Sharpens battle readiness so every action costs proportionally fewer recovery ticks and you win simultaneous initiative ties more often. Can be learned up to 4 times.",
        advancedDetails: [
            "Each rank grants +5% additive Max AP (+5 AP on base 100).",
            "At 4 stacks (maximum), Max AP reaches 120 (+20% capacity), reducing recovery ticks for all actions and skills.",
        ],
    },
    {
        id: "dash",
        name: "Dash",
        tier: 1,
        mode: "active",
        effects: [
            "movement",
            "damage_immunity",
            "multi_step",
            "uninterruptible",
        ],
        resource: "stamina",
        resourceCost: 10,
        attributes: [],
        stats: ["speed", "maxStamina"],
        maxStacks: 1,
        parentSkillId: null,
        implemented: true,
        summary:
            "Dash up to 3 tiles in a direction (10 Stamina, 75 AP across 25-tick steps), passing through creatures while invulnerable.",
        fullDescription:
            "Bursts rapidly forward up to 3 tiles across 3 short timed steps, phasing right through any creatures along the way as if they were not there, though you cannot end on the same tile as one. From activation until the dash finishes (or hits a solid obstacle), incoming damage is blocked completely. Cannot activate if Stamina is below 10, a wall blocks step 1, or every reachable tile ends on a creature.",
        advancedDetails: [
            "Costs 10 Stamina on activation; fails with 0 cost if Stamina < 10, a solid obstacle blocks tile 1, or no open landing tile exists.",
            "Takes 75 total AP divided into three 25-AP movement increments (1 tile each).",
            "Grants complete damage immunity from activation until completion or early wall stop.",
            "Phases through creatures freely without hitting or stopping on them, but never finishes sharing a tile with one.",
        ],
    },
    {
        id: "long_stride",
        name: "Long Stride",
        tier: 1,
        mode: "passive",
        effects: ["subskill", "movement", "multi_step"],
        resource: "none",
        resourceCost: 0,
        attributes: [],
        stats: ["speed"],
        maxStacks: 1,
        parentSkillId: "dash",
        implemented: true,
        summary: "Subskill of Dash: increases Dash range from 3 to 4 tiles.",
        fullDescription:
            "Extends your Dash momentum by 1 additional 25-AP step, letting you cross 4 tiles when the path stays open.",
        advancedDetails: [
            "Requires Dash; modifies only Dash.",
            "Adds a 4th movement increment of 25 AP (100 total AP for 4 clear tiles), retaining Dash's invulnerability and early obstacle stop.",
        ],
    },
    {
        id: "bull_rush",
        name: "Bull Rush",
        tier: 1,
        mode: "active",
        effects: [
            "movement",
            "damage",
            "push",
            "crowd_control",
            "stun",
            "multi_step",
            "uninterruptible",
        ],
        resource: "stamina",
        resourceCost: 25,
        attributes: ["strength"],
        stats: ["physicalDamage", "maxStamina"],
        maxStacks: 1,
        parentSkillId: null,
        implemented: true,
        summary:
            "Charge in a direction, stunning and pushing the first enemy into a wall for Strength-scaled impact damage (25 Stamina).",
        fullDescription:
            "Charges down a straight line with no max distance limit toward any obstacle. If an enemy is along the path after at least 1 free tile, strikes lightly on first contact, immediately stuns them, shoves them ahead until they hit a solid wall, deals heavy impact damage scaled by Strength, and leaves them stunned for 100 ticks after impact. If no enemy is in your path, you still charge straight to the wall, wasting the Stamina.",
        advancedDetails: [
            "Requires 25 Stamina and at least 1 free walkable tile in front of you; does not check ahead for an enemy and wastes Stamina if none is hit.",
            "Moves 1 tile per 75 base AP increment with NO damage immunity; enemies can still strike or stun you mid-charge.",
            "Cannot be manually cancelled by the player, though being stunned stops the charge early.",
            "Contact hit deals 2 + floor(Strength × 0.8) raw damage; wall slam deals 8 + floor(Strength × 2.5) raw damage (armor applies normally).",
            "Target stays stunned from first push until 100 world ticks after slamming into a solid obstacle.",
        ],
    },
    {
        id: "crushing_impact",
        name: "Crushing Impact",
        tier: 1,
        mode: "passive",
        effects: ["subskill", "damage"],
        resource: "none",
        resourceCost: 0,
        attributes: ["strength"],
        stats: ["physicalDamage"],
        maxStacks: 1,
        parentSkillId: "bull_rush",
        implemented: true,
        summary:
            "Subskill of Bull Rush: boosts Bull Rush wall-slam damage by +50%.",
        fullDescription:
            "Channels extra momentum into the final collision of Bull Rush, increasing wall impact damage by half again before armor mitigation.",
        advancedDetails: [
            "Requires Bull Rush; modifies only Bull Rush.",
            "Multiplies Bull Rush wall-impact raw damage by 1.5×.",
        ],
    },
    {
        id: "crimson_siphon",
        name: "Crimson Siphon",
        tier: 2,
        mode: "hybrid",
        effects: ["damage", "lifesteal"],
        resource: "none",
        resourceCost: 0,
        attributes: ["strength", "constitution"],
        stats: ["physicalDamage", "maxHealth"],
        maxStacks: 1,
        parentSkillId: null,
        implemented: false,
        summary:
            "Tier 2 skill (coming soon): drain a fraction of melee damage dealt as Health.",
        fullDescription:
            "Unlocks at Level 15. Future implementation will restore HP on melee hits scaled by Constitution and Strength.",
        advancedDetails: [
            "Tier 2 skill unlocked at Character Level 15.",
            "Effect mechanics will be activated in an upcoming combat update.",
        ],
    },
    {
        id: "arcane_pulse",
        name: "Arcane Pulse",
        tier: 2,
        mode: "active",
        effects: ["damage", "crowd_control", "stun"],
        resource: "mana",
        resourceCost: 15,
        attributes: ["intelligence"],
        stats: ["maxMana"],
        maxStacks: 1,
        parentSkillId: null,
        implemented: false,
        summary:
            "Tier 2 spell (coming soon): spend 15 Mana to blast adjacent foes with Intelligence damage.",
        fullDescription:
            "Unlocks at Level 15. Future implementation will release an Intelligence-scaled shockwave powered by Mana.",
        advancedDetails: [
            "Tier 2 skill unlocked at Character Level 15.",
            "Costs 15 Mana once magic casting is enabled.",
        ],
    },
];

function indexSkillDefinition(raw) {
    const tagIndex = {
        tier: new Set([String(raw.tier)]),
        mode: new Set([raw.mode]),
        effect: new Set(raw.effects ?? []),
        resource: new Set([raw.resource ?? "none"]),
        attribute: new Set(raw.attributes ?? []),
        stat: new Set(raw.stats ?? []),
    };

    const searchBlob = [
        raw.name,
        raw.summary,
        raw.fullDescription,
        raw.mode,
        `tier ${raw.tier}`,
        raw.resource,
        ...(raw.effects ?? []),
        ...(raw.attributes ?? []),
        ...(raw.stats ?? []),
    ]
        .join(" ")
        .toLowerCase();

    return Object.freeze({
        ...raw,
        effects: Object.freeze([...(raw.effects ?? [])]),
        attributes: Object.freeze([...(raw.attributes ?? [])]),
        stats: Object.freeze([...(raw.stats ?? [])]),
        advancedDetails: Object.freeze([...(raw.advancedDetails ?? [])]),
        _tagIndex: tagIndex,
        _searchBlob: searchBlob,
    });
}

export const SKILL_DEFINITIONS = Object.freeze(
    RAW_SKILLS.map(indexSkillDefinition),
);

export const SKILL_MAP = Object.freeze(
    Object.fromEntries(SKILL_DEFINITIONS.map((skill) => [skill.id, skill])),
);

/** Returns a registered skill definition by `skillId`, or null. */
export function getSkillDefinition(skillId) {
    return SKILL_MAP[skillId] ?? null;
}

/** Returns all direct subskills modifying `parentSkillId`. */
export function getSubskillsFor(parentSkillId) {
    return SKILL_DEFINITIONS.filter(
        (skill) => skill.parentSkillId === parentSkillId,
    );
}

/**
 * Fast faceted search across precomputed tag Sets (`O(1)` per selected tag)
 * and lowercase search tokens:
 * - Options within one category combine via OR (matches any selected option in that group).
 * - Non-empty categories combine via AND (must satisfy every active group).
 * - `includeSubskills` defaults true so search can discover subskills too; main tier
 *   lists can pass `includeSubskills: false` if subskills live inside parent tabs.
 */
export function filterSkills(
    skills = SKILL_DEFINITIONS,
    {
        searchText = "",
        selectedTags = {},
        includeSubskills = true,
        ownedSkillIds = null,
    } = {},
) {
    const tokens = searchText
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean);

    const activeCategories = Object.entries(selectedTags).filter(
        ([, values]) => Array.isArray(values) && values.length > 0,
    );

    return skills.filter((skill) => {
        if (skill.parentSkillId) {
            if (!includeSubskills) {
                return false;
            }
            if (ownedSkillIds !== null) {
                const ownsParent =
                    ownedSkillIds instanceof Set
                        ? ownedSkillIds.has(skill.parentSkillId)
                        : (ownedSkillIds[skill.parentSkillId] ?? 0) > 0;
                if (!ownsParent) {
                    return false;
                }
            }
        }

        if (tokens.length > 0) {
            for (const token of tokens) {
                if (!skill._searchBlob.includes(token)) {
                    return false;
                }
            }
        }

        for (const [groupId, selectedValues] of activeCategories) {
            const indexSet = skill._tagIndex[groupId];
            if (!indexSet) return false;
            let matchedGroup = false;
            for (const val of selectedValues) {
                if (indexSet.has(String(val))) {
                    matchedGroup = true;
                    break;
                }
            }
            if (!matchedGroup) return false;
        }

        return true;
    });
}
