import { Component } from "../ecs/component.js";

/**
 * Stores offensive combat statistics (currently damage dice notation) for an entity.
 */
export class CombatStatsComponent extends Component {
    /**
     * Creates a combat stats component.
     *
     * @param {Object} [options={}] - Initial combat stat options.
     * @param {{count: number, sides: number, bonus?: number}} [options.damageDice] - Attack damage dice specification (defaults to `1d4+0`).
     */
    constructor({ damageDice = { count: 1, sides: 4, bonus: 0 } } = {}) {
        super();
        this.damageDice = this.validateDamageDice(damageDice);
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
