import {
    requireNonEmptyString,
    requirePositive,
} from "../components/validation.js";

export class ProcessDefinitionRegistry {
    constructor() {
        this.definitions = new Map();
    }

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

    get(id) {
        return this.definitions.get(id) ?? null;
    }

    has(id) {
        return this.definitions.has(id);
    }

    getAll() {
        return [...this.definitions.values()];
    }
}
