import { Component } from "../ecs/component.js";
import { requirePositive } from "./validation.js";

export class ActionPointComponent extends Component {
    constructor(baseMaximum = 100) {
        super();

        requirePositive(baseMaximum, "Base maximum AP");

        this.baseMaximum = baseMaximum;
    }

    getBaseMaximum() {
        return this.baseMaximum;
    }

    setBaseMaximum(value) {
        requirePositive(value, "Base maximum AP");

        this.baseMaximum = value;
        return this;
    }
}
