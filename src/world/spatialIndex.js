import { PositionComponent } from "../components/positionComponent.js";

/** Formats 3D tile coordinates into a Map lookup key. */
function positionKey(x, y, z) {
    return `${x},${y},${z}`;
}

/**
 * Maintains bidirectional lookup maps between entities and their grid coordinates
 * on a `GridWorld` for fast spatial queries.
 */
export class SpatialIndex {
    constructor(world) {
        if (!world || typeof world.isInBounds !== "function") {
            throw new TypeError("A valid GridWorld is required.");
        }

        this.world = world;
        this.entitiesByPosition = new Map();
        this.positionByEntity = new Map();
        this.entityById = new Map();
    }

    /** Registers `entity` at its `PositionComponent` coordinates. */
    addEntity(entity) {
        if (!entity || !Number.isInteger(entity.id)) {
            throw new TypeError("A valid entity is required.");
        }

        if (this.positionByEntity.has(entity.id)) {
            throw new Error(`Entity ${entity.id} is already indexed.`);
        }

        const position = entity.getComponent(PositionComponent);

        if (!position) {
            throw new Error("Entity requires a PositionComponent.");
        }

        this.validatePosition(position.x, position.y, position.z);

        const key = positionKey(position.x, position.y, position.z);

        if (!this.entitiesByPosition.has(key)) {
            this.entitiesByPosition.set(key, new Set());
        }

        this.entitiesByPosition.get(key).add(entity.id);

        this.positionByEntity.set(entity.id, {
            x: position.x,
            y: position.y,
            z: position.z,
        });

        this.entityById.set(entity.id, entity);

        return true;
    }

    /** Moves an indexed entity to `(x, y, z)` and synchronizes its `PositionComponent`. */
    moveEntity(entityId, x, y, z = 0) {
        this.validatePosition(x, y, z);

        const previous = this.positionByEntity.get(entityId);
        if (!previous) return false;

        const entity = this.entityById.get(entityId);
        const position = entity?.getComponent(PositionComponent);

        if (!position) {
            throw new Error(
                `Indexed entity ${entityId} has no PositionComponent.`,
            );
        }

        const key = positionKey(x, y, z);
        const previousKey = positionKey(previous.x, previous.y, previous.z);

        if (key !== previousKey) {
            const oldOccupants = this.entitiesByPosition.get(previousKey);

            oldOccupants.delete(entityId);

            if (oldOccupants.size === 0) {
                this.entitiesByPosition.delete(previousKey);
            }

            if (!this.entitiesByPosition.has(key)) {
                this.entitiesByPosition.set(key, new Set());
            }

            this.entitiesByPosition.get(key).add(entityId);

            this.positionByEntity.set(entityId, { x, y, z });
        }

        // Keep the entity component synchronized with the index.
        position.x = x;
        position.y = y;
        position.z = z;

        return true;
    }

    /** Removes `entityId` from all spatial lookup structures; returns false if absent. */
    removeEntity(entityId) {
        const position = this.positionByEntity.get(entityId);
        if (!position) return false;

        const key = positionKey(position.x, position.y, position.z);
        const occupants = this.entitiesByPosition.get(key);

        occupants.delete(entityId);

        if (occupants.size === 0) {
            this.entitiesByPosition.delete(key);
        }

        this.positionByEntity.delete(entityId);
        this.entityById.delete(entityId);

        return true;
    }

    /** Returns an array of entity IDs currently occupying `(x, y, z)`. */
    getEntitiesAt(x, y, z = 0) {
        if (!this.world.isInBounds(x, y, z)) return [];

        const ids = this.entitiesByPosition.get(positionKey(x, y, z));
        return ids ? [...ids] : [];
    }

    /** Returns a cloned `{ x, y, z }` position for `entityId`, or null if unindexed. */
    getPosition(entityId) {
        const position = this.positionByEntity.get(entityId);
        return position ? { ...position } : null;
    }

    /** Returns all entities currently registered in this spatial index. */
    getAllEntities() {
        return [...this.entityById.values()];
    }

    /** Returns all active indexed entities possessing every component in `ComponentTypes`. */
    getEntitiesWith(...ComponentTypes) {
        const results = [];

        for (const entity of this.entityById.values()) {
            if (!entity.active) continue;

            if (
                ComponentTypes.every((ComponentType) =>
                    entity.hasComponent(ComponentType),
                )
            ) {
                results.push(entity);
            }
        }

        return results;
    }

    /** Returns IDs of entities within Euclidean `radius` of `(x, y)` on plane `z`. */
    getEntitiesInRadius(x, y, radius, z = 0) {
        if (
            typeof radius !== "number" ||
            !Number.isFinite(radius) ||
            radius < 0
        ) {
            throw new RangeError("Radius must be a non-negative number.");
        }

        const results = [];

        for (const [entityId, position] of this.positionByEntity) {
            if (position.z !== z) continue;

            const dx = position.x - x;
            const dy = position.y - y;

            if (Math.hypot(dx, dy) <= radius) {
                results.push(entityId);
            }
        }

        return results;
    }

    /** Throws `RangeError` if `(x, y, z)` falls outside the associated `GridWorld`. */
    validatePosition(x, y, z) {
        if (!this.world.isInBounds(x, y, z)) {
            throw new RangeError("Entity position is outside the world.");
        }
    }
}
