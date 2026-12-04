import { Component } from "../ecs/component.js";
import { requireNonNegative, requirePositive } from "./validation.js";

export class HealthComponent extends Component {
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

    get isAlive() {
        return this.current > 0;
    }
}
