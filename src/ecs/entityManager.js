import { Entity } from "./entity.js";

export class EntityManager {
    constructor() {
        this.entities = new Map();
        this.nextId = 1;
    }

    createEntity(name = "Entity") {
        const entity = new Entity(this.nextId++, name);

        this.entities.set(entity.id, entity);

        return entity;
    }

    getEntity(id) {
        return this.entities.get(id);
    }

    destroyEntity(id) {
        const entity = this.entities.get(id);

        if (!entity) {
            return false;
        }

        entity.destroy();
        this.entities.delete(id);

        return true;
    }

    getAllEntities() {
        return [...this.entities.values()];
    }

    getEntitiesWith(...ComponentTypes) {
        if (ComponentTypes.length === 0) {
            throw new Error("At least one component type is required.");
        }

        return this.getAllEntities().filter((entity) =>
            ComponentTypes.every((type) => entity.hasComponent(type)),
        );
    }

    clear() {
        for (const entity of this.entities.values()) {
            entity.destroy();
        }

        this.entities.clear();
    }
}
