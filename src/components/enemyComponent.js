import { Component } from "../ecs/component.js";

/**
 * Marks an entity as an enemy and links it to its archetype definition ID.
 */
export class EnemyComponent extends Component {
    /**
     * Creates an enemy marker component.
     *
     * @param {string} archetypeId - Non-empty enemy archetype identifier.
     */
    constructor(archetypeId) {
        super();

        if (typeof archetypeId !== "string" || !archetypeId.trim()) {
            throw new TypeError(
                "Enemy archetype ID must be a non-empty string.",
            );
        }

        this.archetypeId = archetypeId;
    }

    /**
     * Returns the enemy's archetype identifier.
     *
     * @returns {string} Archetype ID.
     */
    getArchetypeId() {
        return this.archetypeId;
    }
}
