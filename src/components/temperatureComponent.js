import { Component } from "../ecs/component.js";
import { requireFiniteNumber } from "./validation.js";

/**
 * Tracks an entity's current temperature in degrees Celsius.
 */
export class TemperatureComponent extends Component {
    /**
     * Creates a temperature component.
     *
     * @param {number} [celsius=20] - Initial finite temperature in °C (defaults to room temperature).
     */
    constructor(celsius = 20) {
        super();

        requireFiniteNumber(celsius, "temperature");

        this.celsius = celsius;
    }
}
