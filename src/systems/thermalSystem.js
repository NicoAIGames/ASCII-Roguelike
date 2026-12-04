import { MaterialComponent } from "../components/materialComponent.js";
import { TemperatureComponent } from "../components/temperatureComponent.js";
import { MaterialProperties } from "../materials/materialProperties.js";
import { MaterialRegistry } from "../materials/materialRegistry.js";

/**
 * Simulates thermal energy changes and conductive heat exchange between entities
 * based on their composite material heat capacities and TemperatureComponents.
 */
export class ThermalSystem {
    /**
     * @param {MaterialRegistry} materialRegistry - Registry used to compute entity heat capacities.
     */
    constructor(materialRegistry) {
        if (!(materialRegistry instanceof MaterialRegistry)) {
            throw new TypeError("A MaterialRegistry is required.");
        }

        this.materialRegistry = materialRegistry;
    }

    /**
     * Computes the total heat capacity (J/K) of `entity` from its MaterialComponent.
     *
     * @param {object} entity - Entity with a positive-capacity MaterialComponent.
     * @returns {number} Heat capacity in J/K.
     */
    getHeatCapacity(entity) {
        const materials = entity.getComponent(MaterialComponent);

        if (!materials) {
            throw new Error(
                `Entity ${entity.name} has no material composition.`,
            );
        }

        const properties = new MaterialProperties(
            materials,
            this.materialRegistry,
        );

        const capacity = properties.getTotalHeatCapacityJPerK();

        if (!Number.isFinite(capacity) || capacity <= 0) {
            throw new Error(
                `Entity ${entity.name} has no valid heat capacity.`,
            );
        }

        return capacity;
    }

    /**
     * Adds or removes thermal energy (`energyJ`) from `entity`, updating its
     * TemperatureComponent by `energyJ / heatCapacity`.
     *
     * @param {object} entity - Entity with MaterialComponent and TemperatureComponent.
     * @param {number} energyJ - Signed thermal energy in Joules.
     * @returns {{energyJ: number, heatCapacityJPerK: number, temperatureChangeC: number, finalTemperatureC: number}}
     */
    applyEnergy(entity, energyJ) {
        if (!entity || typeof entity.getComponent !== "function") {
            throw new TypeError("A valid entity is required.");
        }

        if (typeof energyJ !== "number" || !Number.isFinite(energyJ)) {
            throw new TypeError("Energy must be a finite number.");
        }

        const temperature = entity.getComponent(TemperatureComponent);

        if (!temperature) {
            throw new Error(
                `Entity ${entity.name} has no TemperatureComponent.`,
            );
        }

        const heatCapacity = this.getHeatCapacity(entity);
        const temperatureChange = energyJ / heatCapacity;

        temperature.celsius += temperatureChange;

        return {
            energyJ,
            heatCapacityJPerK: heatCapacity,
            temperatureChangeC: temperatureChange,
            finalTemperatureC: temperature.celsius,
        };
    }

    /**
     * Transfers conductive heat between `source` and `target` over `elapsedTime`
     * with thermal `conductanceWPerK`, clamped so large time steps cannot
     * overshoot the two-body thermal equilibrium temperature.
     *
     * @param {object} source - First entity.
     * @param {object} target - Second entity.
     * @param {number} conductanceWPerK - Thermal conductance in Watts per Kelvin (>= 0).
     * @param {number} elapsedTime - Duration in seconds (>= 0).
     * @returns {{energyTransferredJ: number, sourceTemperatureC: number, targetTemperatureC: number}}
     */
    transferHeat(source, target, conductanceWPerK, elapsedTime) {
        if (
            typeof conductanceWPerK !== "number" ||
            !Number.isFinite(conductanceWPerK) ||
            conductanceWPerK < 0
        ) {
            throw new RangeError(
                "Thermal conductance must be a non-negative finite number.",
            );
        }

        if (
            typeof elapsedTime !== "number" ||
            !Number.isFinite(elapsedTime) ||
            elapsedTime < 0
        ) {
            throw new RangeError(
                "Elapsed time must be a non-negative finite number.",
            );
        }

        const sourceTemperature = source.getComponent(TemperatureComponent);
        const targetTemperature = target.getComponent(TemperatureComponent);

        if (!sourceTemperature || !targetTemperature) {
            throw new Error("Both entities need a TemperatureComponent.");
        }

        const temperatureDifference =
            sourceTemperature.celsius - targetTemperature.celsius;

        if (
            temperatureDifference === 0 ||
            elapsedTime === 0 ||
            conductanceWPerK === 0
        ) {
            return {
                energyTransferredJ: 0,
                sourceTemperatureC: sourceTemperature.celsius,
                targetTemperatureC: targetTemperature.celsius,
            };
        }

        const sourceCapacity = this.getHeatCapacity(source);
        const targetCapacity = this.getHeatCapacity(target);

        // Positive energy flows from source to target.
        const requestedEnergy =
            temperatureDifference * conductanceWPerK * elapsedTime;

        // Two isolated bodies cannot exchange enough heat to pass
        // each other's final equilibrium temperature:
        // Q_eq = |dT| * (C1 * C2) / (C1 + C2).
        const equilibriumLimit =
            (Math.abs(temperatureDifference) *
                (sourceCapacity * targetCapacity)) /
            (sourceCapacity + targetCapacity);

        const energyMagnitude = Math.min(
            Math.abs(requestedEnergy),
            equilibriumLimit,
        );

        const energy = Math.sign(requestedEnergy) * energyMagnitude;

        this.applyEnergy(source, -energy);
        this.applyEnergy(target, energy);

        return {
            energyTransferredJ: energy,
            sourceTemperatureC: sourceTemperature.celsius,
            targetTemperatureC: targetTemperature.celsius,
        };
    }
}
