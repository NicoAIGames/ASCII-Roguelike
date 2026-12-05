import { Component } from "../ecs/component.js";

/**
 * Stores offensive and defensive combat statistics for an entity, including
 * weapon damage dice, To-Hit, Evasion, Flat/Percentage Armor, and minimum damage floor.
 */
export class CombatStatsComponent extends Component {
    /**
     * Creates a combat stats component.
     *
     * @param {Object} [options={}] - Initial combat stat options.
     * @param {{count: number, sides: number, bonus?: number}} [options.damageDice] - Attack damage dice specification (defaults to `1d4+0`).
     * @param {number} [options.toHitBonus=0] - Base To-Hit rating offset.
     * @param {number} [options.evasionBonus=0] - Base Evasion rating offset.
     * @param {number} [options.flatArmor=0] - Flat damage reduction from gear/anatomy.
     * @param {number} [options.percentArmor=0] - Percentage damage reduction (`-100..90`).
     * @param {number} [options.minDamageOnHit=1] - Minimum damage taken on a successful hit (`1` default, `0` with future skill).
     * @param {number} [options.meleeStrengthScale=1] - Multiplier applied to Strength melee damage bonus.
     * @param {number} [options.rangedDexScale=0] - Extra Dexterity To-Hit scaling for ranged weapons/classes.
     * @param {boolean} [options.isRanged=false] - Whether this entity's equipped attack counts as ranged.
     */
    constructor({
        damageDice = { count: 1, sides: 4, bonus: 0 },
        toHitBonus = 0,
        evasionBonus = 0,
        flatArmor = 0,
        percentArmor = 0,
        minDamageOnHit = 1,
        meleeStrengthScale = 1,
        rangedDexScale = 0,
        damageMultiplier = 1,
        isRanged = false,
    } = {}) {
        super();
        this.damageDice = this.validateDamageDice(damageDice);

        for (const [name, value] of Object.entries({
            toHitBonus,
            evasionBonus,
            flatArmor,
            percentArmor,
            minDamageOnHit,
            meleeStrengthScale,
            rangedDexScale,
            damageMultiplier,
        })) {
            if (typeof value !== "number" || !Number.isFinite(value)) {
                throw new TypeError(`${name} must be a finite number.`);
            }
        }

        if (minDamageOnHit < 0 || meleeStrengthScale < 0 || rangedDexScale < 0) {
            throw new RangeError(
                "minDamageOnHit, meleeStrengthScale, and rangedDexScale must be non-negative.",
            );
        }

        if (damageMultiplier <= 0) {
            throw new RangeError("damageMultiplier must be positive.");
        }

        this.toHitBonus = toHitBonus;
        this.evasionBonus = evasionBonus;
        this.flatArmor = flatArmor;
        this.percentArmor = percentArmor;
        this.minDamageOnHit = minDamageOnHit;
        this.meleeStrengthScale = meleeStrengthScale;
        this.rangedDexScale = rangedDexScale;
        this.damageMultiplier = damageMultiplier;
        this.isRanged = Boolean(isRanged);
    }

    /**
     * Validates and normalizes a `{ count, sides, bonus }` damage dice descriptor.
     *
     * @param {{count: number, sides: number, bonus?: number}} dice - Dice specification.
     * @returns {{count: number, sides: number, bonus: number}} Normalized dice object.
     */
    validateDamageDice(dice) {
        if (!dice || typeof dice !== "object") {
            throw new TypeError("Damage dice must be an object.");
        }

        const { count, sides, bonus = 0 } = dice;

        if (!Number.isInteger(count) || count <= 0) {
            throw new RangeError("Dice count must be a positive integer.");
        }

        if (!Number.isInteger(sides) || sides <= 0) {
            throw new RangeError("Dice sides must be a positive integer.");
        }

        if (!Number.isFinite(bonus)) {
            throw new TypeError("Dice bonus must be a finite number.");
        }

        return { count, sides, bonus };
    }

    /**
     * Returns a shallow copy of the damage dice configuration so external
     * callers cannot mutate internal component state.
     *
     * @returns {{count: number, sides: number, bonus: number}} Damage dice copy.
     */
    getDamageDice() {
        return { ...this.damageDice };
    }

    /**
     * Validates and replaces the entity's damage dice configuration.
     *
     * @param {{count: number, sides: number, bonus?: number}} dice - New dice specification.
     * @returns {CombatStatsComponent} This component for chaining.
     */
    setDamageDice(dice) {
        this.damageDice = this.validateDamageDice(dice);
        return this;
    }
}
