function cloneDefinition(definition) {
    return {
        ...definition,
        damageDice: { ...definition.damageDice },
        tags: [...definition.tags],
    };
}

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

    if (color !== undefined) {
        validated.color = color;
    }

    return validated;
}

export class EnemyArchetypeRegistry {
    constructor(definitions = []) {
        if (!Array.isArray(definitions)) {
            throw new TypeError("Enemy definitions must be an array.");
        }

        this.definitions = new Map();

        for (const definition of definitions) {
            this.register(definition);
        }
    }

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

    has(id) {
        return this.definitions.has(id);
    }

    get(id) {
        const definition = this.definitions.get(id);

        return definition ? cloneDefinition(definition) : undefined;
    }

    getAll() {
        return [...this.definitions.values()].map(cloneDefinition);
    }

    unregister(id) {
        return this.definitions.delete(id);
    }

    get size() {
        return this.definitions.size;
    }
}
