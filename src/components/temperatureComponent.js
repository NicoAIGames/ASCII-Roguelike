import { Component } from "../ecs/component.js";
import { requireFiniteNumber } from "./validation.js";

export class TemperatureComponent extends Component {
    constructor(celsius = 20) {
        super();

        requireFiniteNumber(celsius, "temperature");

        this.celsius = celsius;
    }
}
