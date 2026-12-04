import { Component } from "../ecs/component.js";

/** Supported numeric stat modifier modes. */
const VALID_MODES = ["add", "multiply"];

/**
 * Maintains a collection of named additive or multiplicative stat modifiers
 * attached to an entity.
 */
export class StatModifierComponent extends Component {
    /**
     * Creates a stat modifier component and validates any initial modifiers.
     *
     * @param {Array<{id: string, stat: string, mode: ("add"|"multiply"), value: number}>} [modifiers=[]] - Initial stat modifiers.
     */
    constructor(modifiers = []) {
        super();

        if (!Array.isArray(modifiers)) {
            throw new TypeError("Modifiers must be an array.");
        }

        this.modifiers = [];

        for (const modifier of modifiers) {
            this.addModifier(modifier);
        }
    }

    /**
     * Validates and registers a stat modifier with a unique ID.
     * Multiplicative modifiers must be non-negative to prevent negative stat inversions.
     *
     * @param {{id: string, stat: string, mode: ("add"|"multiply"), value: number}} modifier - Modifier definition.
     * @returns {StatModifierComponent} This component for chaining.
     */
    addModifier({ id, stat, mode, value }) {
        if (typeof id !== "string" || !id.trim()) {
            throw new TypeError("Modifier ID must be a non-empty string.");
        }

        if (this.modifiers.some((modifier) => modifier.id === id)) {
            throw new Error(`Duplicate modifier ID: ${id}`);
        }

        if (typeof stat !== "string" || !stat.trim()) {
            throw new TypeError("Modifier stat must be a non-empty string.");
        }

        if (!VALID_MODES.includes(mode)) {
            throw new Error(`Invalid modifier mode: ${mode}`);
        }

        if (typeof value !== "number" || !Number.isFinite(value)) {
            throw new TypeError("Modifier value must be a finite number.");
        }

        if (mode === "multiply" && value < 0) {
            throw new RangeError(
                "Multiplicative modifiers cannot be negative.",
            );
        }

        this.modifiers.push({ id, stat, mode, value });

        return this;
    }

    /**
     * Removes a modifier by its unique identifier.
     *
     * @param {string} id - Modifier ID to remove.
     * @returns {boolean} True if a matching modifier was removed.
     */
    removeModifier(id) {
        const index = this.modifiers.findIndex(
            (modifier) => modifier.id === id,
        );

        if (index === -1) {
            return false;
        }

        this.modifiers.splice(index, 1);
        return true;
    }

    /**
     * Returns shallow copies of all modifiers targeting a specific stat.
     *
     * @param {string} stat - Stat identifier.
     * @returns {Array<{id: string, stat: string, mode: string, value: number}>} Matching modifier copies.
     */
    getModifiersForStat(stat) {
        return this.modifiers
            .filter((modifier) => modifier.stat === stat)
            .map((modifier) => ({ ...modifier }));
    }

    /**
     * Returns shallow copies of every modifier stored on this component.
     *
     * @returns {Array<{id: string, stat: string, mode: string, value: number}>} Cloned modifier list.
     */
    getAllModifiers() {
        return this.modifiers.map((modifier) => ({ ...modifier }));
    }
}
