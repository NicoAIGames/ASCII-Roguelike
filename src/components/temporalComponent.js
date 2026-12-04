import { Component } from "../ecs/component.js";
import { requireUnitInterval } from "./validation.js";

export class TemporalComponent extends Component {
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
