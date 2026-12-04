import { Entity } from "./entity.js";

/**
 * Central registry that creates, stores, queries, and destroys ECS entities.
 */
export class EntityManager {
    /**
     * Initializes an empty entity store with monotonically increasing IDs starting at 1.
     */
    constructor() {
        this.entities = new Map();
        this.nextId = 1;
    }

    /**
     * Allocates and registers a new entity with a unique sequential ID.
     *
     * @param {string} [name="Entity"] - Optional entity name.
     * @returns {Entity} The newly created entity.
     */
    createEntity(name = "Entity") {
        const entity = new Entity(this.nextId++, name);

        this.entities.set(entity.id, entity);

        return entity;
    }

    /**
     * Looks up an entity by its numeric ID.
     *
     * @param {number} id - Entity identifier.
     * @returns {Entity|undefined} The matching entity, or undefined if not found.
     */
    getEntity(id) {
        return this.entities.get(id);
    }

    /**
     * Destroys an entity and removes it from the registry.
     *
     * @param {number} id - Entity identifier to destroy.
     * @returns {boolean} True if the entity existed and was destroyed.
     */
    destroyEntity(id) {
        const entity = this.entities.get(id);

        if (!entity) {
            return false;
        }

        entity.destroy();
        this.entities.delete(id);

        return true;
    }

    /**
     * Returns a snapshot array of all currently registered entities.
     *
     * @returns {Entity[]} All tracked entities.
     */
    getAllEntities() {
        return [...this.entities.values()];
    }

    /**
     * Queries all registered entities that possess every specified component type.
     *
     * @param {...Function} ComponentTypes - One or more component constructors.
     * @returns {Entity[]} Entities matching all required component types.
     */
    getEntitiesWith(...ComponentTypes) {
        if (ComponentTypes.length === 0) {
            throw new Error("At least one component type is required.");
        }

        return this.getAllEntities().filter((entity) =>
            ComponentTypes.every((type) => entity.hasComponent(type)),
        );
    }

    /**
     * Destroys all entities and empties the registry without resetting `nextId`.
     */
    clear() {
        for (const entity of this.entities.values()) {
            entity.destroy();
        }

        this.entities.clear();
    }
}
