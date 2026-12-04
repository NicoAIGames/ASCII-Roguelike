/**
 * Immutable catalog of terrain definitions keyed by terrain ID, validating
 * movement and vision properties upon registration.
 */
export class TerrainRegistry {
    constructor() {
        this.terrains = new Map();
    }

    /** Validates, clones, deeply freezes, and registers a terrain definition. */
    register(definition) {
        this.validate(definition);

        if (this.terrains.has(definition.id)) {
            throw new Error(`Terrain already registered: ${definition.id}`);
        }

        const stored = structuredClone(definition);

        this.terrains.set(stored.id, this.deepFreeze(stored));

        return this.terrains.get(definition.id);
    }

    /** Returns the frozen terrain definition for `id`, or undefined if unregistered. */
    get(id) {
        return this.terrains.get(id);
    }

    /** Returns true if a terrain with `id` is registered. */
    has(id) {
        return this.terrains.has(id);
    }

    /** Returns an array of all registered terrain definitions. */
    getAll() {
        return [...this.terrains.values()];
    }

    /** Validates required terrain fields, movement constraints, vision opacity, and tags. */
    validate(definition) {
        if (!definition || typeof definition !== "object") {
            throw new TypeError("Terrain definition must be an object.");
        }

        if (typeof definition.id !== "string" || !definition.id.trim()) {
            throw new TypeError("Terrain ID must be a non-empty string.");
        }

        if (typeof definition.name !== "string" || !definition.name.trim()) {
            throw new TypeError("Terrain name must be a non-empty string.");
        }

        if (!definition.movement || typeof definition.movement !== "object") {
            throw new TypeError("Terrain must define movement properties.");
        }

        if (!definition.vision || typeof definition.vision !== "object") {
            throw new TypeError("Terrain must define vision properties.");
        }

        if (typeof definition.movement.walkable !== "boolean") {
            throw new TypeError("movement.walkable must be a boolean.");
        }

        if (definition.movement.allowedModes !== undefined) {
            if (
                !Array.isArray(definition.movement.allowedModes) ||
                definition.movement.allowedModes.some(
                    (mode) => typeof mode !== "string" || !mode.trim(),
                )
            ) {
                throw new TypeError(
                    "movement.allowedModes must contain non-empty strings.",
                );
            }

            if (
                new Set(definition.movement.allowedModes).size !==
                definition.movement.allowedModes.length
            ) {
                throw new Error(
                    "movement.allowedModes cannot contain duplicates.",
                );
            }
        }

        this.requirePositive(definition.movement.cost, "movement.cost");

        this.requireUnitInterval(definition.vision.opacity, "vision.opacity");

        if (
            !Array.isArray(definition.tags) ||
            definition.tags.some(
                (tag) => typeof tag !== "string" || !tag.trim(),
            )
        ) {
            throw new TypeError("Terrain tags must be non-empty strings.");
        }
    }

    requireFinite(value, name) {
        if (typeof value !== "number" || !Number.isFinite(value)) {
            throw new TypeError(`${name} must be a finite number.`);
        }
    }

    requirePositive(value, name) {
        this.requireFinite(value, name);

        if (value <= 0) {
            throw new RangeError(`${name} must be greater than zero.`);
        }
    }

    requireUnitInterval(value, name) {
        this.requireFinite(value, name);

        if (value < 0 || value > 1) {
            throw new RangeError(`${name} must be between 0 and 1.`);
        }
    }

    /** Recursively freezes an object graph to prevent runtime mutation of registry data. */
    deepFreeze(object) {
        Object.freeze(object);

        for (const value of Object.values(object)) {
            if (value && typeof value === "object" && !Object.isFrozen(value)) {
                this.deepFreeze(value);
            }
        }

        return object;
    }
}
