import {
    requireNonEmptyString,
    requirePositive,
} from "../components/validation.js";

/**
 * Registry mapping process type IDs to their update handlers and default
 * scheduling metadata.
 */
export class ProcessDefinitionRegistry {
    constructor() {
        this.definitions = new Map();
    }

    /**
     * Validates and stores a frozen process definition.
     *
     * @param {object} definition - Process definition containing `id`, `updateInterval`, `update`, and optional `stackingMode`.
     */
    register(definition) {
        requireNonEmptyString(definition.id, "definition.id");
        requirePositive(definition.updateInterval, "definition.updateInterval");

        if (typeof definition.update !== "function") {
            throw new TypeError(
                "A process definition must have an update function.",
            );
        }

        if (this.definitions.has(definition.id)) {
            throw new Error(`Duplicate process definition: ${definition.id}`);
        }

        this.definitions.set(
            definition.id,
            Object.freeze({
                id: definition.id,
                updateInterval: definition.updateInterval,
                stackingMode: definition.stackingMode ?? "independent",
                update: definition.update,
            }),
        );
    }

    /**
     * Retrieves a process definition by ID, or null if not registered.
     *
     * @param {string} id - Process type identifier.
     * @returns {object|null} The frozen definition or null.
     */
    get(id) {
        return this.definitions.get(id) ?? null;
    }

    /**
     * Checks whether a process definition exists for `id`.
     *
     * @param {string} id - Process type identifier.
     * @returns {boolean} True if registered.
     */
    has(id) {
        return this.definitions.has(id);
    }

    /**
     * Returns all registered process definitions.
     *
     * @returns {Array<object>} Array of frozen process definitions.
     */
    getAll() {
        return [...this.definitions.values()];
    }
}
