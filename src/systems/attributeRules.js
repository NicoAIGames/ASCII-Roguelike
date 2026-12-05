import { ATTRIBUTE_IDS } from "../components/attributeComponent.js";

/**
 * Pure formulas for attribute point-buy costs, level-up progression rules,
 * derived combat/survival stats, and hit/mitigation calculations.
 *
 * Kept uncapped so attributes remain functional from rank 0 through 1000+.
 */

export const STARTING_FREE_ATTRIBUTE_POINTS = ATTRIBUTE_IDS.length;
export const LEVEL_UP_ATTRIBUTE_POINTS = 1;
export const LEVEL_UP_SKILL_INTERVAL = 5;
export const REGEN_OUT_OF_COMBAT_TICKS = 1000;
export const REGEN_TICK_INTERVAL_TICKS = 500;

export const DEFAULT_PLAYER_BASE_ATTRIBUTES = Object.freeze({
    strength: 1,
    constitution: 2,
    endurance: 1,
    toughness: 1,
    dexterity: 1,
    intelligence: 1,
    willpower: 1,
    charisma: 1,
    luck: 1,
});

export const RESOURCE_TURN_TICKS = 100;

export const PLACEHOLDER_SKILLS = Object.freeze([
    {
        id: "iron_skin",
        nameKey: "skill.ironSkin",
        fallbackName: "Iron Skin",
        descKey: "skill.ironSkinDesc",
        fallbackDesc:
            "Allows armor mitigation to reduce incoming hits to 0 damage (effect coming soon).",
    },
    {
        id: "heavy_blows",
        nameKey: "skill.heavyBlows",
        fallbackName: "Heavy Blows",
        descKey: "skill.heavyBlowsDesc",
        fallbackDesc:
            "Boosts melee damage scaling with Strength (effect coming soon).",
    },
    {
        id: "fleet_step",
        nameKey: "skill.fleetStep",
        fallbackName: "Fleet Step",
        descKey: "skill.fleetStepDesc",
        fallbackDesc:
            "Improves evasion and movement speed in combat (effect coming soon).",
    },
    {
        id: "treasure_hunter",
        nameKey: "skill.treasureHunter",
        fallbackName: "Treasure Hunter",
        descKey: "skill.treasureHunterDesc",
        fallbackDesc:
            "Further increases enemy loot retention and item rarity (effect coming soon).",
    },
]);

/**
 * Returns XP required to reach `level + 1` from `level`.
 * Starts smoothly (`25, 42, 61, 84, 109...`) while compounding quadratically
 * (`+ 1.5*(L-1)^2`) so early levels flow naturally and deeper endless levels
 * require steadily more XP.
 */
export function getXpRequiredForNextLevel(level) {
    if (!Number.isInteger(level) || level < 1) {
        throw new RangeError("level must be an integer >= 1.");
    }
    const offset = level - 1;
    return Math.max(10, Math.round(25 + 15 * offset + 1.5 * offset * offset));
}

export const ITEM_RANK_ORDER = Object.freeze({
    weak: 0,
    basic: 1,
    quality: 2,
});

const ITEM_RANK_BASE_DROP_CHANCE = Object.freeze([0.3, 0.15, 0.06]);
const ITEM_RANK_BASE_SPAWN_CHANCE = Object.freeze([0.42, 0.18, 0.08]);

/**
 * Resolves a numeric tier rank index (`0` = weak, `1` = basic, `2` = quality, ...).
 */
export function getItemRankIndex(tierOrRank = "basic") {
    if (typeof tierOrRank === "number" && Number.isFinite(tierOrRank)) {
        return Math.max(0, Math.floor(tierOrRank));
    }
    return ITEM_RANK_ORDER[tierOrRank] ?? 1;
}

/**
 * Returns the Luck threshold at which `tierOrRank` reaches a `2x` multiplier
 * (`10` for weak, `100` for basic, `1000` for quality, and `10^(rank+1)` generally).
 */
export function getItemRankDoubleAtLuck(tierOrRank = "basic") {
    const rankIndex = getItemRankIndex(tierOrRank);
    return 10 * Math.pow(10, rankIndex);
}

/**
 * Single smooth Luck factor applied identically before and after `doubleAtLuck`:
 * `M(L) = 2^(log10(1 + 9 * L / doubleAtLuck))`.
 * - At `L = 0`: `1x`
 * - At `L = doubleAtLuck`: exact `2x`
 * - Past `doubleAtLuck`: keeps trying to double on every 10x Luck (`~3.89x` at 10x, `~7.75x` at 100x).
 */
export function computeDecadeDoublingLuckMultiplier(
    luck = 0,
    doubleAtLuck = 100,
) {
    const safeLuck = Math.max(0, luck);
    const threshold = Math.max(1, doubleAtLuck);
    return Math.pow(2, Math.log10(1 + (9 * safeLuck) / threshold));
}

/**
 * Applies Luck to a base probability `[0, 1)` cleanly:
 * preserves the first doubling (`2 * baseChance`, capped at `0.85`) when
 * achievable, then bends with asymptotic diminishing returns (`pivot + h * e / (h + e)`)
 * so higher decades still matter strongly and approach 100% without ever hitting 100%.
 */
export function applyLuckProbabilityCurve(
    baseChance,
    luck = 0,
    doubleAtLuck = 100,
) {
    const base = Math.min(0.95, Math.max(0.001, baseChance));
    const multiplier = computeDecadeDoublingLuckMultiplier(luck, doubleAtLuck);
    const raw = base * multiplier;
    const pivot = Math.min(0.85, base * 2);

    if (raw <= pivot) {
        return raw;
    }

    const headroom = 1 - pivot;
    const excess = raw - pivot;
    return pivot + headroom * (excess / (headroom + excess));
}

function getBaseChanceFromTable(
    table,
    tierOrRank = "basic",
    { depth = 1, enemyDifficulty = 1 } = {},
) {
    const rankIndex = getItemRankIndex(tierOrRank);
    const base =
        rankIndex < table.length
            ? table[rankIndex]
            : table[table.length - 1] *
              Math.pow(0.4, rankIndex - (table.length - 1));
    const contextScale =
        1 +
        Math.max(0, depth - 1) * 0.03 +
        Math.max(0, enemyDifficulty - 1) * 0.05;
    return base * contextScale;
}

/**
 * Computes enemy item drop chance in `(0, 1)` using the unified Luck curve
 * (`2x` weak at 10 Luck, `2x` basic at 100 Luck, `2x` quality at 1000 Luck, etc.)
 * with asymptotic diminishing returns past the first doubling so it never hits 100%.
 */
export function computeLuckDropSurvivalChance(luck = 0, options = {}) {
    const opts =
        typeof options === "number" ? { baseChance: options } : (options ?? {});
    const tier = opts.tier ?? "basic";
    const depth = opts.depth ?? 1;
    const enemyDifficulty = opts.enemyDifficulty ?? 1;
    const base =
        opts.baseChance ??
        getBaseChanceFromTable(ITEM_RANK_BASE_DROP_CHANCE, tier, {
            depth,
            enemyDifficulty,
        });
    return applyLuckProbabilityCurve(base, luck, getItemRankDoubleAtLuck(tier));
}

/**
 * Computes enemy item spawn chance on generation in `(0, 1)`, using an
 * independent base probability table and the shared asymptotic Luck curve.
 */
export function computeLuckLootSpawnChance(luck = 0, options = {}) {
    const opts = options ?? {};
    const tier = opts.tier ?? "weak";
    const depth = opts.depth ?? 1;
    const enemyDifficulty = opts.enemyDifficulty ?? 1;
    const base =
        opts.baseChance ??
        getBaseChanceFromTable(ITEM_RANK_BASE_SPAWN_CHANCE, tier, {
            depth,
            enemyDifficulty,
        });
    return applyLuckProbabilityCurve(base, luck, getItemRankDoubleAtLuck(tier));
}

/**
 * Net bonus chance above baseline for `quality` gear spawns driven by Luck.
 */
export function computeLuckLootQualityBonus(luck = 0) {
    return (
        computeLuckLootSpawnChance(luck, { tier: "quality" }) -
        ITEM_RANK_BASE_SPAWN_CHANCE[2]
    );
}

/**
 * Character-creation point-buy cost to advance a single attribute from
 * `currentRank` to `currentRank + 1` (`1, 1, 2, 2, 3, 3, ...`).
 *
 * With 7 starting points, a player can raise all 7 attributes to 1 OR
 * specialize up to rank 4 in one attribute while neglecting the rest.
 */
export function getCharacterCreationPointCost(currentRank) {
    if (!Number.isInteger(currentRank) || currentRank < 0) {
        throw new RangeError(
            "currentRank must be a non-negative integer.",
        );
    }
    return Math.floor(currentRank / 2) + 1;
}

/**
 * Total character-creation points required to reach `targetRank` from 0.
 */
export function getTotalCharacterCreationCost(targetRank) {
    if (!Number.isInteger(targetRank) || targetRank < 0) {
        throw new RangeError(
            "targetRank must be a non-negative integer.",
        );
    }

    let total = 0;
    for (let rank = 0; rank < targetRank; rank++) {
        total += getCharacterCreationPointCost(rank);
    }
    return total;
}

/**
 * Cost per attribute rank gained from post-creation level-ups (`1` point = `+1` rank).
 * Difficulty scales via XP curve rather than multiplying point costs.
 */
export function getLevelUpAttributeCost() {
    return 1;
}

/**
 * Computes asymptotic diminishing-returns resistance in `[0, maxCap)`.
 */
export function computeDiminishingResistance(statValue, halfPoint, maxCap = 0.95) {
    const safeStat = Math.max(0, statValue);
    if (safeStat === 0) return 0;
    return maxCap * (safeStat / (safeStat + halfPoint));
}

/**
 * Computes all derived gameplay stats from effective attribute values.
 *
 * @param {object} attributes - Effective values for the 7 core attributes.
 * @param {object} [options={}]
 * @param {number} [options.meleeStrengthScale=1] - Class/build multiplier for STR melee damage.
 * @param {number} [options.rangedDexScale=0] - Extra DEX To-Hit multiplier for ranged specialists.
 * @param {boolean} [options.isRanged=false] - Whether an active attack uses a ranged weapon.
 * @returns {object} Derived combat, defense, regen, speed, and resistance stats.
 */
export function computeDerivedAttributeStats(
    attributes = {},
    {
        meleeStrengthScale = 1,
        rangedDexScale = 0,
        isRanged = false,
    } = {},
) {
    const str = Math.max(0, attributes.strength ?? 0);
    const con = Math.max(0, attributes.constitution ?? 0);
    const end = Math.max(0, attributes.endurance ?? 0);
    const tou = Math.max(0, attributes.toughness ?? 0);
    const dex = Math.max(0, attributes.dexterity ?? 0);
    const int = Math.max(0, attributes.intelligence ?? 0);
    const wil = Math.max(0, attributes.willpower ?? 0);
    const cha = Math.max(0, attributes.charisma ?? 0);
    const lck = Math.max(0, attributes.luck ?? 0);

    const maxHealth = Math.max(1, Math.round(50 + 10 * con));
    const maxStamina = Math.max(1, Math.round(20 + 5 * end));
    const maxMana = Math.max(1, Math.round(20 + 5 * int));
    const regenDelayTurns = con <= 0 ? null : Math.max(1, 11 - Math.floor(con));
    const regenAmount =
        con <= 0 ? 0 : 1 + Math.floor(Math.max(0, con - 10) / 5);

    const rangedToHitBonus = isRanged ? dex * rangedDexScale : 0;

    return {
        maxHealth,
        maxStamina,
        maxMana,
        carryCapacity: 50 + 15 * str,
        meleeDamageBonus: str * meleeStrengthScale,
        baseFlatArmor: Math.floor((tou + 1) / 2),
        basePercentArmor: Math.round(computeDiminishingResistance(tou, 25, 50)),
        armorDefenseMultiplier: 1 + 0.05 * tou,
        toHit: dex * 2 + rangedToHitBonus,
        evasion: dex * 2,
        speedBonus: (dex - 1) * 0.025,
        stealth: dex * 2,
        magicPowerBonus: int,
        poisonResistance: computeDiminishingResistance(end, 20, 0.9),
        mentalResistance: computeDiminishingResistance(wil, 20, 0.9),
        crowdControlResistance: computeDiminishingResistance(wil, 20, 0.9),
        instantDeathResistance: computeDiminishingResistance(wil, 25, 0.85),
        regenDelayTurns,
        regenAmount,
        socialBonus: cha,
        dropSurvivalBonus: computeDecadeDoublingLuckMultiplier(lck, 100) - 1,
        lootQualityBonus: computeLuckLootQualityBonus(lck),
    };
}

/**
 * Computes final hit probability in `[0.10, 0.95]` comparing attacker `toHit`
 * against defender `evasion`.
 */
export function computeHitChance(attackerToHit = 0, defenderEvasion = 0) {
    const diff = attackerToHit - defenderEvasion;
    return Math.max(0.1, Math.min(0.95, 0.75 + diff * 0.025));
}

/**
 * Mitigates `rawDamage` using defender Percentage Armor first (supporting
 * negative % penalties down to `-100%` or positive mitigation up to `90%`),
 * followed by Flat Armor subtraction, respecting `minDamageOnHit` (usually `1`,
 * or `0` when unlocked by a defensive skill).
 */
export function resolveMitigatedDamage({
    rawDamage,
    flatArmor = 0,
    percentArmor = 0,
    minDamageOnHit = 1,
}) {
    const safeRaw = Math.max(0, rawDamage);
    const clampedPct = Math.max(-100, Math.min(90, percentArmor));
    const afterPercent = safeRaw * (1 - clampedPct / 100);
    const afterFlat = Math.floor(afterPercent - flatArmor);
    const floorDamage = Math.max(0, Math.floor(minDamageOnHit));

    return Math.max(floorDamage, afterFlat);
}

/**
 * Computes the Luck multiplier applied to out-of-combat HP regeneration tests:
 * scales linearly from `1x` at Luck `0` to `2x` at Luck `1000`, then doubles
 * every 10x order of magnitude (`4x` at `10000`, `8x` at `100000`, `2^(log10(L)-2)`).
 *
 * @param {number} [luck=0] - Actor Luck attribute.
 * @returns {number} Non-clamped probability multiplier (`>= 1`).
 */
export function computeRegenLuckMultiplier(luck = 0) {
    return computeDecadeDoublingLuckMultiplier(luck, 1000);
}

/**
 * Computes the probability `[0, 0.99]` of passing extra HP regeneration test
 * `stepIndex` (`1` = 2nd HP, unlocked at `CON 2`), starting at `25% * (0.5^(stepIndex-1))`,
 * compounding `1%` relative reduction in failure difficulty every `5` CON ranks past
 * unlock (`0.99^(ranksPastUnlock / 5)`), and scaled by `computeRegenLuckMultiplier`.
 */
export function getRegenStepSuccessChance(
    stepIndex,
    constitution = 0,
    luck = 0,
) {
    const conRank = Math.floor(Math.max(0, constitution));
    if (conRank < stepIndex + 1 || stepIndex < 1) {
        return 0;
    }

    const baseSuccess = 0.25 * Math.pow(0.5, stepIndex - 1);
    const ranksPastUnlock = Math.max(0, conRank - (stepIndex + 1));
    // Logarithmic-hyperbolic diminishing returns: ~1% failure relief at +5 CON,
    // slowing sharply at high CON while still contributing and staying < 100%.
    const relief = (0.01 / Math.LN2) * Math.log1p(ranksPastUnlock / 5);
    const difficultyMultiplier = 1 / (1 + relief);
    const chanceWithCon = 1 - (1 - baseSuccess) * difficultyMultiplier;

    return applyLuckProbabilityCurve(chanceWithCon, luck, 1000);
}

/**
 * Rolls out-of-combat HP regeneration on a 5-turn regen boundary.
 * Returns `0` at `CON <= 0`, always `1` at `CON === 1`, and `1..CON` via
 * sequential per-point tests for `CON >= 2`.
 */
export function rollOutOfCombatRegen({
    constitution = 0,
    luck = 0,
    random = Math.random,
} = {}) {
    const conRank = Math.floor(Math.max(0, constitution));
    if (conRank <= 0) return 0;
    if (conRank === 1) return 1;

    let heal = 1;
    for (let step = 1; step <= conRank - 1; step++) {
        const chance = getRegenStepSuccessChance(step, conRank, luck);
        if (random() < chance) {
            heal += 1;
        } else {
            break;
        }
    }

    return heal;
}
