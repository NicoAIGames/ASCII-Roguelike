import { Component } from "../ecs/component.js";
import {
    requireFiniteNumber,
    requireNonEmptyString,
    requireUnitInterval,
} from "./validation.js";

/** Supported rule evaluation modes for interaction modifiers. */
const VALID_MODES = ["multiply", "add", "set", "immune", "absorb"];

/**
 * Holds prioritized, optionally temperature-conditioned rules that alter incoming
 * interactions (such as damage types or environmental effects) on an entity.
 */
export class InteractionModifierComponent extends Component {
    /**
     * Validates and stores an array of interaction modifier rules with unique IDs.
     *
     * Mode-specific `value` constraints:
     * - `"multiply"` / `"set"`: non-negative finite number.
     * - `"add"`: any finite number.
     * - `"absorb"`: unit interval `[0, 1]` representing absorption fraction.
     * - `"immune"`: value unused (defaults to `0`).
     *
     * @param {Array<Object>} [rules=[]] - Interaction rule definitions.
     */
    constructor(rules = []) {
        super();

        if (!Array.isArray(rules)) {
            throw new TypeError("Interaction rules must be an array.");
        }

        const ids = new Set();

        this.rules = rules.map((rule) => {
            requireNonEmptyString(rule.id, "rule.id");
            requireNonEmptyString(rule.interactionType, "rule.interactionType");

            if (ids.has(rule.id)) {
                throw new Error(`Duplicate interaction rule ID: ${rule.id}`);
            }

            ids.add(rule.id);

            if (!VALID_MODES.includes(rule.mode)) {
                throw new TypeError(
                    `Invalid interaction modifier mode: ${rule.mode}`,
                );
            }

            if (!Number.isInteger(rule.priority ?? 0)) {
                throw new TypeError("Rule priority must be an integer.");
            }

            const value = rule.value ?? 0;

            if (rule.mode === "multiply" || rule.mode === "set") {
                requireFiniteNumber(value, "rule.value");

                if (value < 0) {
                    throw new RangeError("Rule value cannot be negative.");
                }
            } else if (rule.mode === "add") {
                requireFiniteNumber(value, "rule.value");
            } else if (rule.mode === "absorb") {
                requireUnitInterval(value, "rule.value");
            }

            const condition = rule.condition ?? {};

            if (
                condition.minTemperatureC !== undefined &&
                condition.maxTemperatureC !== undefined &&
                condition.minTemperatureC > condition.maxTemperatureC
            ) {
                throw new RangeError(
                    "Minimum temperature cannot exceed maximum temperature.",
                );
            }

            if (condition.minTemperatureC !== undefined) {
                requireFiniteNumber(
                    condition.minTemperatureC,
                    "condition.minTemperatureC",
                );
            }

            if (condition.maxTemperatureC !== undefined) {
                requireFiniteNumber(
                    condition.maxTemperatureC,
                    "condition.maxTemperatureC",
                );
            }

            // Shallow-copy condition so external mutations to input objects cannot leak in.
            return {
                id: rule.id,
                interactionType: rule.interactionType,
                mode: rule.mode,
                value,
                priority: rule.priority ?? 0,
                condition: { ...condition },
            };
        });
    }
}
