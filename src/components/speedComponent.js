import { Component } from "../ecs/component.js";
import { requirePositive } from "./validation.js";

/**
 * Stores an entity's base action/movement speed multiplier (where `1` is normal
 * speed). Effective speed may be further adjusted by `StatModifierComponent`.
 */
export class SpeedComponent extends Component {
    /**
     * Creates a speed component.
     *
     * @param {number} [baseSpeed=1] - Positive base speed multiplier.
     */
    constructor(baseSpeed = 1) {
        super();

        requirePositive(baseSpeed, "Base speed");

        this.baseSpeed = baseSpeed;
    }

    /**
     * Returns the unmodified base speed.
     *
     * @returns {number} Base speed multiplier.
     */
    getBaseSpeed() {
        return this.baseSpeed;
    }

    /**
     * Updates the base speed after validating it is positive.
     *
     * @param {number} value - New positive base speed.
     * @returns {SpeedComponent} This component for chaining.
     */
    setBaseSpeed(value) {
        requirePositive(value, "Base speed");

        this.baseSpeed = value;
        return this;
    }
}
