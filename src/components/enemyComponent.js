import { Component } from "../ecs/component.js";

/**
 * Marks an entity as an enemy and links it to its archetype definition ID,
 * XP reward value, and humanoid equipment flag.
 */
export class EnemyComponent extends Component {
    /**
     * Creates an enemy marker component.
     *
     * @param {string} archetypeId - Non-empty enemy archetype identifier.
     * @param {Object} [options={}]
     * @param {number} [options.xpReward=0] - Experience awarded when defeated.
     * @param {boolean} [options.isHumanoid=false] - Whether this enemy uses full inventory & equipment.
     */
    constructor(archetypeId, { xpReward = 0, isHumanoid = false } = {}) {
        super();

        if (typeof archetypeId !== "string" || !archetypeId.trim()) {
            throw new TypeError(
                "Enemy archetype ID must be a non-empty string.",
            );
        }

        if (typeof xpReward !== "number" || !Number.isFinite(xpReward) || xpReward < 0) {
            throw new RangeError("xpReward must be a non-negative finite number.");
        }

        this.archetypeId = archetypeId;
        this.xpReward = xpReward;
        this.isHumanoid = Boolean(isHumanoid);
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
