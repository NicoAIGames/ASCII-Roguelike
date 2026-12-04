import { Component } from "../ecs/component.js";
import { requirePositive } from "./validation.js";

/**
 * Stores an entity's base action-point (AP) capacity used by the turn/time
 * scheduling system. Effective maximum AP may be modified by `StatModifierComponent`.
 */
export class ActionPointComponent extends Component {
    /**
     * Creates an action point component.
     *
     * @param {number} [baseMaximum=100] - Positive base AP ceiling per turn cycle.
     */
    constructor(baseMaximum = 100) {
        super();

        requirePositive(baseMaximum, "Base maximum AP");

        this.baseMaximum = baseMaximum;
    }

    /**
     * Returns the unmodified base AP maximum.
     *
     * @returns {number} Base maximum AP.
     */
    getBaseMaximum() {
        return this.baseMaximum;
    }

    /**
     * Updates the base AP maximum after validating it is positive.
     *
     * @param {number} value - New positive base maximum AP.
     * @returns {ActionPointComponent} This component for chaining.
     */
    setBaseMaximum(value) {
        requirePositive(value, "Base maximum AP");

        this.baseMaximum = value;
        return this;
    }
}
