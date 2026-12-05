/**
 * Pure formulas for attribute point-buy costs, level-up progression rules,
 * derived combat/survival stats, and hit/mitigation calculations.
 *
 * Kept uncapped so attributes remain functional from rank 0 through 1000+.
 */

export const STARTING_FREE_ATTRIBUTE_POINTS = 7;
export const LEVEL_UP_ATTRIBUTE_POINTS = 1;
export const LEVEL_UP_SKILL_INTERVAL = 5;

export const DEFAULT_PLAYER_BASE_ATTRIBUTES = Object.freeze({
    strength: 1,
    constitution: 2,
    toughness: 1,
    dexterity: 1,
    intelligence: 1,
    willpower: 1,
    charisma: 1,
});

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
    const tou = Math.max(0, attributes.toughness ?? 0);
    const dex = Math.max(0, attributes.dexterity ?? 0);
    const int = Math.max(0, attributes.intelligence ?? 0);
    const wil = Math.max(0, attributes.willpower ?? 0);
    const cha = Math.max(0, attributes.charisma ?? 0);

    const maxHealth = Math.max(1, Math.round(10 + 5 * con));
    const regenDelayTurns = con <= 0 ? null : Math.max(1, 11 - Math.floor(con));
    const regenAmount =
        con <= 0 ? 0 : 1 + Math.floor(Math.max(0, con - 10) / 5);

    const rangedToHitBonus = isRanged ? dex * rangedDexScale : 0;

    return {
        maxHealth,
        carryCapacity: 50 + 15 * str,
        meleeDamageBonus: str * meleeStrengthScale,
        baseFlatArmor: Math.floor((tou + 1) / 2),
        basePercentArmor: Math.round(computeDiminishingResistance(tou, 25, 50)),
        armorDefenseMultiplier: 1 + 0.05 * tou,
        toHit: dex * 2 + rangedToHitBonus,
        evasion: dex * 2,
        speedBonus: (dex - 1) * 0.025,
        stealth: dex * 2,
        maxMana: 10 * int,
        magicPowerBonus: int,
        poisonResistance: computeDiminishingResistance(con, 20, 0.9),
        mentalResistance: computeDiminishingResistance(wil, 20, 0.9),
        crowdControlResistance: computeDiminishingResistance(wil, 20, 0.9),
        instantDeathResistance: computeDiminishingResistance(wil, 25, 0.85),
        regenDelayTurns,
        regenAmount,
        socialBonus: cha,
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
