import { StatModifierComponent } from "../components/statModifierComponent.js";
import { SpeedComponent } from "../components/speedComponent.js";
import { ActionPointComponent } from "../components/actionPointComponent.js";

export class StatResolver {
    constructor() {
        this.statDefinitions = new Map();

        this.registerStat("speed", SpeedComponent, "baseSpeed");
        this.registerStat("maximumAP", ActionPointComponent, "baseMaximum");
    }

    registerStat(stat, ComponentType, property) {
        if (typeof stat !== "string" || !stat.trim()) {
            throw new TypeError("Stat must be a non-empty string.");
        }

        if (typeof ComponentType !== "function") {
            throw new TypeError("ComponentType must be a constructor.");
        }

        if (typeof property !== "string" || !property.trim()) {
            throw new TypeError("Property must be a non-empty string.");
        }

        if (this.statDefinitions.has(stat)) {
            throw new Error(`Stat already registered: ${stat}`);
        }

        this.statDefinitions.set(stat, {
            ComponentType,
            property,
        });

        return this;
    }

    getEffectiveStat(entity, stat) {
        if (!entity || typeof entity.getComponent !== "function") {
            throw new TypeError("A valid entity is required.");
        }

        const definition = this.statDefinitions.get(stat);

        if (!definition) {
            throw new Error(`Unknown stat: ${stat}`);
        }

        const component = entity.getComponent(definition.ComponentType);

        if (!component) {
            throw new Error(
                `Entity is missing the component required for stat: ${stat}`,
            );
        }

        const baseValue = component[definition.property];

        return this.getEffectiveValue(entity, stat, baseValue);
    }

    getEffectiveValue(entity, stat, baseValue) {
        if (!entity || typeof entity.getComponent !== "function") {
            throw new TypeError("A valid entity is required.");
        }

        if (typeof stat !== "string" || !stat.trim()) {
            throw new TypeError("Stat must be a non-empty string.");
        }

        if (typeof baseValue !== "number" || !Number.isFinite(baseValue)) {
            throw new TypeError("Base value must be a finite number.");
        }

        const modifierComponent = entity.getComponent(StatModifierComponent);

        if (!modifierComponent) {
            return baseValue;
        }

        const modifiers = modifierComponent.getModifiersForStat(stat);

        let additiveTotal = 0;
        let multiplicativeTotal = 1;

        for (const modifier of modifiers) {
            if (modifier.mode === "add") {
                additiveTotal += modifier.value;
            } else if (modifier.mode === "multiply") {
                multiplicativeTotal *= modifier.value;
            }
        }

        return (baseValue + additiveTotal) * multiplicativeTotal;
    }
}
