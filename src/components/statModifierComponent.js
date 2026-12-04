import { Component } from "../ecs/component.js";

const VALID_MODES = ["add", "multiply"];

export class StatModifierComponent extends Component {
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

    getModifiersForStat(stat) {
        return this.modifiers
            .filter((modifier) => modifier.stat === stat)
            .map((modifier) => ({ ...modifier }));
    }

    getAllModifiers() {
        return this.modifiers.map((modifier) => ({ ...modifier }));
    }
}
