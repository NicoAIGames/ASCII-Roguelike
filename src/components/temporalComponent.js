import { Component } from "../ecs/component.js";
import { requireUnitInterval } from "./validation.js";

/**
 * Stores an entity's resistance or immunity to time-alteration effects
 * (such as time dilation, haste, or temporal slows).
 */
export class TemporalComponent extends Component {
    /**
     * Creates a temporal resistance component.
     *
     * @param {Object} [options={}] - Temporal resistance settings.
     * @param {number} [options.timeResistance=0] - Fractional resistance in `[0, 1]` (`0` = none, `1` = full).
     * @param {boolean} [options.immuneToTimeEffects=false] - Whether temporal effects are bypassed entirely.
     */
    constructor({ timeResistance = 0, immuneToTimeEffects = false } = {}) {
        super();

        requireUnitInterval(timeResistance, "timeResistance");

        if (typeof immuneToTimeEffects !== "boolean") {
            throw new TypeError("immuneToTimeEffects must be a boolean.");
        }

        this.timeResistance = timeResistance;
        this.immuneToTimeEffects = immuneToTimeEffects;
    }
}
