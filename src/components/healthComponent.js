import { Component } from "../ecs/component.js";
import { requireNonNegative, requirePositive } from "./validation.js";

/**
 * Tracks an entity's hit points with the invariant `0 <= current <= maximum`.
 */
export class HealthComponent extends Component {
    /**
     * Creates a health component.
     *
     * @param {number} current - Initial hit points (non-negative, `<= maximum`).
     * @param {number} maximum - Positive maximum hit points.
     */
    constructor(current, maximum) {
        super();

        requireNonNegative(current, "current health");
        requirePositive(maximum, "maximum health");

        if (current > maximum) {
            throw new RangeError(
                "Current health cannot exceed maximum health.",
            );
        }

        this.current = current;
        this.maximum = maximum;
    }

    /**
     * Whether the entity still has positive hit points.
     *
     * @returns {boolean} True when `current > 0`.
     */
    get isAlive() {
        return this.current > 0;
    }
}
