/**
 * Abstract base class for ECS systems that process entities matching a set of
 * required component types.
 */
export class System {
    /**
     * Creates a system with an optional list of required component classes.
     *
     * @param {Function[]} [requiredComponents=[]] - Component constructors an entity must have.
     */
    constructor(requiredComponents = []) {
        this.requiredComponents = requiredComponents;
        this.enabled = true;
    }

    /**
     * Fetches entities from the manager that satisfy this system's component requirements.
     *
     * @param {import("./entityManager.js").EntityManager} entityManager - Entity registry.
     * @returns {import("./entity.js").Entity[]} Matching entities (or all entities if none required).
     */
    getRelevantEntities(entityManager) {
        if (this.requiredComponents.length === 0) {
            return entityManager.getAllEntities();
        }

        return entityManager.getEntitiesWith(...this.requiredComponents);
    }

    /**
     * Executes one update step of this system. Subclasses must override this method.
     *
     * @param {Object} context - Simulation/turn context provided by the caller.
     */
    update(context) {
        throw new Error(`${this.constructor.name} must implement update().`);
    }
}
