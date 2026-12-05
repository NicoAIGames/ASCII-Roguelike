import { Component } from "../ecs/component.js";

export const ATTRIBUTE_IDS = Object.freeze([
    "strength",
    "constitution",
    "endurance",
    "toughness",
    "dexterity",
    "intelligence",
    "willpower",
    "charisma",
    "luck",
]);

function validateAttributeValue(value, name) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
        throw new RangeError(
            `${name} must be a non-negative finite number.`,
        );
    }
}

/**
 * Stores uncapped core character attributes (`strength`, `constitution`,
 * `endurance`, `toughness`, `dexterity`, `intelligence`, `willpower`, `charisma`, `luck`).
 */
export class AttributeComponent extends Component {
    /**
     * @param {Object} [initialValues={}] - Map of attribute IDs to non-negative numeric values (default `0`).
     */
    constructor(initialValues = {}) {
        super();
        if (!initialValues || typeof initialValues !== "object") {
            throw new TypeError("Initial attributes must be an object.");
        }

        for (const id of ATTRIBUTE_IDS) {
            const value = initialValues[id] ?? 0;
            validateAttributeValue(value, id);
            this[id] = value;
        }
    }

    /** Returns the base value of attribute `id`. */
    getAttribute(id) {
        if (!ATTRIBUTE_IDS.includes(id)) {
            throw new TypeError(`Unknown attribute: ${id}`);
        }
        return this[id];
    }

    /** Sets base attribute `id` to `value`. */
    setAttribute(id, value) {
        if (!ATTRIBUTE_IDS.includes(id)) {
            throw new TypeError(`Unknown attribute: ${id}`);
        }
        validateAttributeValue(value, id);
        this[id] = value;
        return this;
    }

    /** Returns a plain object snapshot of all base attributes. */
    getAll() {
        const snapshot = {};
        for (const id of ATTRIBUTE_IDS) {
            snapshot[id] = this[id];
        }
        return snapshot;
    }
}
