import { MaterialComponent } from "../components/materialComponent.js";
import { InteractionModifierComponent } from "../components/interactionModifierComponent.js";
import { MaterialProperties } from "../materials/materialProperties.js";

/**
 * Resolves the effective magnitude of an interaction (such as fire or poison
 * damage) against a target by combining mass-weighted material modifier rules
 * with entity-level InteractionModifierComponent rules.
 */
export class InteractionResolver {
    /**
     * @param {import("../materials/materialRegistry.js").MaterialRegistry} materialRegistry - Registry used to look up part material modifiers.
     */
    constructor(materialRegistry) {
        this.materialRegistry = materialRegistry;
    }

    /**
     * Resolves an interaction against `target`, returning original, final,
     * absorbed, and prevented magnitudes.
     *
     * @param {object} options
     * @param {object} options.target - Target entity (or object with optional `getComponent`).
     * @param {string} options.interactionType - Interaction identifier (e.g., `"fire_damage"`).
     * @param {number} options.magnitude - Non-negative base magnitude before modifiers.
     * @param {number} [options.temperatureC] - Optional ambient/target temperature for conditional rules.
     * @returns {{interactionType: string, originalMagnitude: number, finalMagnitude: number, absorbedMagnitude: number, preventedMagnitude: number}}
     */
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

        // When composed of materials, split the incoming magnitude across parts
        // proportionally by mass fraction before applying entity-wide modifiers.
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

    /**
     * Filters `rules` to matching `interactionType` and conditions, sorts by
     * ascending `priority`, and sequentially transforms `magnitude` while
     * tracking absorbed and prevented amounts.
     *
     * @param {number} magnitude - Starting magnitude for this rule pass.
     * @param {Array<object>} rules - Candidate modifier rules.
     * @param {string} interactionType - Target interaction type.
     * @param {object} context - Evaluation context (e.g., `temperatureC`).
     * @param {object|null} [previousState=null] - Prior state to accumulate absorbed/prevented totals onto.
     * @returns {{magnitude: number, absorbedMagnitude: number, preventedMagnitude: number}}
     */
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

            // Prevented magnitude tracks any reduction not accounted for by absorption.
            const newlyAbsorbed = state.absorbedMagnitude - previousAbsorbed;

            state.preventedMagnitude += Math.max(
                0,
                previousMagnitude - state.magnitude - newlyAbsorbed,
            );
        }

        return state;
    }

    /**
     * Checks whether all constraints in `condition` (such as temperature bounds)
     * are satisfied by `context`.
     *
     * @param {object} condition - Rule condition constraints.
     * @param {object} context - Runtime context values.
     * @returns {boolean}
     */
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
