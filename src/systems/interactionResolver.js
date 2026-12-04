import { MaterialComponent } from "../components/materialComponent.js";
import { InteractionModifierComponent } from "../components/interactionModifierComponent.js";
import { MaterialProperties } from "../materials/materialProperties.js";

export class InteractionResolver {
    constructor(materialRegistry) {
        this.materialRegistry = materialRegistry;
    }

    resolve({ target, interactionType, magnitude, temperatureC }) {
        if (!target) {
            throw new TypeError("An interaction target is required.");
        }

        if (
            typeof interactionType !== "string" ||
            interactionType.trim() === ""
        ) {
            throw new TypeError("Interaction type is required.");
        }

        if (
            typeof magnitude !== "number" ||
            !Number.isFinite(magnitude) ||
            magnitude < 0
        ) {
            throw new RangeError(
                "Interaction magnitude must be a non-negative number.",
            );
        }

        const context = { temperatureC };

        let state = {
            magnitude: 0,
            absorbedMagnitude: 0,
            preventedMagnitude: 0,
        };

        const materialComponent = target.getComponent?.(MaterialComponent);

        if (materialComponent) {
            const properties = new MaterialProperties(
                materialComponent,
                this.materialRegistry,
            );

            const parts = properties.getParts();
            const totalMass = parts.reduce((sum, part) => sum + part.massKg, 0);

            for (const part of parts) {
                const fraction = part.massKg / totalMass;
                const contribution = magnitude * fraction;

                const partState = this.applyRules(
                    contribution,
                    part.material.interactionModifiers ?? [],
                    interactionType,
                    context,
                );

                state.magnitude += partState.magnitude;
                state.absorbedMagnitude += partState.absorbedMagnitude;
                state.preventedMagnitude += partState.preventedMagnitude;
            }
        } else {
            state.magnitude = magnitude;
        }

        const entityModifiers = target.getComponent?.(
            InteractionModifierComponent,
        );

        if (entityModifiers) {
            state = this.applyRules(
                state.magnitude,
                entityModifiers.rules,
                interactionType,
                context,
                state,
            );
        }

        return {
            interactionType,
            originalMagnitude: magnitude,
            finalMagnitude: state.magnitude,
            absorbedMagnitude: state.absorbedMagnitude,
            preventedMagnitude: state.preventedMagnitude,
        };
    }

    applyRules(
        magnitude,
        rules,
        interactionType,
        context,
        previousState = null,
    ) {
        const state = previousState
            ? {
                  magnitude,
                  absorbedMagnitude: previousState.absorbedMagnitude,
                  preventedMagnitude: previousState.preventedMagnitude,
              }
            : {
                  magnitude,
                  absorbedMagnitude: 0,
                  preventedMagnitude: 0,
              };

        const matchingRules = rules
            .filter(
                (rule) =>
                    rule.interactionType === interactionType &&
                    this.conditionMatches(rule.condition ?? {}, context),
            )
            .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0));

        for (const rule of matchingRules) {
            const previousMagnitude = state.magnitude;
            const previousAbsorbed = state.absorbedMagnitude;

            switch (rule.mode) {
                case "multiply":
                    state.magnitude *= rule.value;
                    break;

                case "add":
                    state.magnitude = Math.max(0, state.magnitude + rule.value);
                    break;

                case "set":
                    state.magnitude = rule.value;
                    break;

                case "immune":
                    state.magnitude = 0;
                    break;

                case "absorb": {
                    const absorbed = state.magnitude * rule.value;
                    state.magnitude -= absorbed;
                    state.absorbedMagnitude += absorbed;
                    break;
                }
            }

            const newlyAbsorbed = state.absorbedMagnitude - previousAbsorbed;

            state.preventedMagnitude += Math.max(
                0,
                previousMagnitude - state.magnitude - newlyAbsorbed,
            );
        }

        return state;
    }

    conditionMatches(condition, context) {
        if (
            condition.minTemperatureC !== undefined &&
            (context.temperatureC === undefined ||
                context.temperatureC < condition.minTemperatureC)
        ) {
            return false;
        }

        if (
            condition.maxTemperatureC !== undefined &&
            (context.temperatureC === undefined ||
                context.temperatureC > condition.maxTemperatureC)
        ) {
            return false;
        }

        return true;
    }
}
