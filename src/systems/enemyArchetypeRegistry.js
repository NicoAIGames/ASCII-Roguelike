/**
 * Returns a defensive copy of an enemy archetype definition so callers
 * cannot mutate internal `damageDice` or `tags` structures.
 */
function cloneDefinition(definition) {
    return {
        ...definition,
        damageDice: { ...definition.damageDice },
        tags: [...definition.tags],
    };
}

/**
 * Validates all required fields and invariants of an enemy archetype definition
 * and returns a normalized object with defaults applied.
 */
function validateDefinition(definition) {
    if (!definition || typeof definition !== "object") {
        throw new TypeError("Enemy definition must be an object.");
    }

    const {
        id,
        name,
        description = "",
        glyph,
        color,
        maxHealth,
        speed,
        damageDice,
        toHitBonus = 0,
        evasionBonus = 0,
        flatArmor = 0,
        percentArmor = 0,
        behaviorId = "aggressive",
        tags = [],
    } = definition;

    if (typeof id !== "string" || !id.trim()) {
        throw new TypeError("Enemy ID must be a non-empty string.");
    }

    if (typeof name !== "string" || !name.trim()) {
        throw new TypeError("Enemy name must be a non-empty string.");
    }

    if (typeof description !== "string") {
        throw new TypeError("Enemy description must be a string.");
    }

    if (typeof glyph !== "string" || glyph.length !== 1) {
        throw new TypeError("Enemy glyph must be exactly one character.");
    }

    if (
        color !== undefined &&
        (typeof color !== "string" || !color.trim())
    ) {
        throw new TypeError("Enemy color must be a non-empty string.");
    }

    if (!Number.isFinite(maxHealth) || maxHealth <= 0) {
        throw new RangeError("Enemy maximum health must be positive.");
    }

    if (!Number.isFinite(speed) || speed <= 0) {
        throw new RangeError("Enemy speed must be positive.");
    }

    if (!damageDice || typeof damageDice !== "object") {
        throw new TypeError("Enemy damage dice must be an object.");
    }

    const { count, sides, bonus = 0 } = damageDice;

    if (!Number.isInteger(count) || count <= 0) {
        throw new RangeError("Damage dice count must be a positive integer.");
    }

    if (!Number.isInteger(sides) || sides <= 0) {
        throw new RangeError("Damage die sides must be a positive integer.");
    }

    if (!Number.isFinite(bonus)) {
        throw new TypeError("Damage dice bonus must be finite.");
    }

    if (typeof behaviorId !== "string" || !behaviorId.trim()) {
        throw new TypeError("Behavior ID must be a non-empty string.");
    }

    if (
        !Array.isArray(tags) ||
        !tags.every((tag) => typeof tag === "string" && tag.trim())
    ) {
        throw new TypeError(
            "Enemy tags must be an array of non-empty strings.",
        );
    }

    for (const [statName, statValue] of Object.entries({
        toHitBonus,
        evasionBonus,
        flatArmor,
        percentArmor,
    })) {
        if (typeof statValue !== "number" || !Number.isFinite(statValue)) {
            throw new TypeError(`Enemy ${statName} must be finite.`);
        }
    }

    const validated = {
        id,
        name,
        description,
        glyph,
        maxHealth,
        speed,
        damageDice: { count, sides, bonus },
        behaviorId,
        tags: [...tags],
    };

    for (const key of [
        "toHitBonus",
        "evasionBonus",
        "flatArmor",
        "percentArmor",
        "xpReward",
        "isHumanoid",
        "lootProfile",
        "damageMultiplier",
    ]) {
        if (definition[key] !== undefined) {
            validated[key] = definition[key];
        }
    }

    if (definition.baseAttributes !== undefined) {
        validated.baseAttributes = { ...definition.baseAttributes };
    }

    if (color !== undefined) {
        validated.color = color;
    }

    return validated;
}

/**
 * Registry of validated enemy archetype definitions indexed by archetype ID.
 */
export class EnemyArchetypeRegistry {
    /**
     * @param {Array<object>} [definitions=[]] - Initial archetype definitions to register.
     */
    constructor(definitions = []) {
        if (!Array.isArray(definitions)) {
            throw new TypeError("Enemy definitions must be an array.");
        }

        this.definitions = new Map();

        for (const definition of definitions) {
            this.register(definition);
        }
    }

    /**
     * Validates and registers a new enemy archetype definition.
     *
     * @param {object} definition - Archetype specification.
     * @returns {EnemyArchetypeRegistry} `this` for chaining.
     */
    register(definition) {
        const validated = validateDefinition(definition);

        if (this.definitions.has(validated.id)) {
            throw new Error(
                `Enemy archetype already registered: ${validated.id}`,
            );
        }

        this.definitions.set(validated.id, validated);

        return this;
    }

    /**
     * Checks whether an archetype is registered under `id`.
     *
     * @param {string} id - Archetype ID.
     * @returns {boolean}
     */
    has(id) {
        return this.definitions.has(id);
    }

    /**
     * Returns a cloned definition for `id`, or `undefined` if not found.
     *
     * @param {string} id - Archetype ID.
     * @returns {object|undefined}
     */
    get(id) {
        const definition = this.definitions.get(id);

        return definition ? cloneDefinition(definition) : undefined;
    }

    /**
     * Returns cloned copies of all registered enemy archetype definitions.
     *
     * @returns {Array<object>}
     */
    getAll() {
        return [...this.definitions.values()].map(cloneDefinition);
    }

    /**
     * Removes an archetype definition by ID.
     *
     * @param {string} id - Archetype ID.
     * @returns {boolean} True if an entry was removed.
     */
    unregister(id) {
        return this.definitions.delete(id);
    }

    /**
     * Number of registered enemy archetypes.
     *
     * @returns {number}
     */
    get size() {
        return this.definitions.size;
    }
}
