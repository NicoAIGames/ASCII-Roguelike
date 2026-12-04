import { Component } from "../ecs/component.js";
import { requirePositive } from "./validation.js";

export class SpeedComponent extends Component {
    constructor(baseSpeed = 1) {
        super();

        requirePositive(baseSpeed, "Base speed");

        this.baseSpeed = baseSpeed;
    }

    getBaseSpeed() {
        return this.baseSpeed;
    }

    setBaseSpeed(value) {
        requirePositive(value, "Base speed");

        this.baseSpeed = value;
        return this;
    }
}
