import { MovementComponent } from "../components/movementComponent.js";
import { PositionComponent } from "../components/positionComponent.js";

export class MovementSystem {
    constructor({
        entityManager,
        spatialIndex,
        terrainRegistry,
        eventBus = null,
    }) {
        if (!entityManager || !spatialIndex || !terrainRegistry) {
            throw new TypeError(
                "MovementSystem requires an EntityManager, " +
                    "SpatialIndex, and TerrainRegistry.",
            );
        }

        this.entityManager = entityManager;
        this.spatialIndex = spatialIndex;
        this.terrainRegistry = terrainRegistry;
        this.eventBus = eventBus;
    }

    moveEntity(entityId, dx, dy, options = {}) {
        if (
            !Number.isInteger(dx) ||
            !Number.isInteger(dy) ||
            Math.abs(dx) > 1 ||
            Math.abs(dy) > 1 ||
            (dx === 0 && dy === 0)
        ) {
            return {
                success: false,
                reason: "invalid_movement",
            };
        }

        const entity = this.entityManager.getEntity(entityId);

        if (!entity || !entity.active) {
            return {
                success: false,
                reason: "entity_not_found",
            };
        }

        const position = entity.getComponent(PositionComponent);
        const movement = entity.getComponent(MovementComponent);

        if (!position || !movement) {
            return {
                success: false,
                reason: "missing_component",
            };
        }

        const mode = options.mode ?? movement.currentMode;

        if (!movement.canUseMode(mode)) {
            return {
                success: false,
                reason: "unsupported_movement_mode",
            };
        }

        const destination = {
            x: position.x + dx,
            y: position.y + dy,
            z: position.z,
        };

        if (
            !this.spatialIndex.world.isInBounds(
                destination.x,
                destination.y,
                destination.z,
            )
        ) {
            return {
                success: false,
                reason: "out_of_bounds",
            };
        }

        const terrainId =
            typeof this.spatialIndex.world.getTerrain === "function"
                ? this.spatialIndex.world.getTerrain(
                      destination.x,
                      destination.y,
                      destination.z,
                  )
                : this.spatialIndex.world.getTile(
                      destination.x,
                      destination.y,
                      destination.z,
                  )?.terrainId;

        const terrain = this.terrainRegistry.get(terrainId);

        if (!terrain) {
            return {
                success: false,
                reason: "unknown_terrain",
            };
        }

        const movementProperties = terrain.movement;

        const canTraverse =
            mode === "walk"
                ? movementProperties.walkable
                : (movementProperties.allowedModes?.includes(mode) ?? false);

        if (!canTraverse) {
            return {
                success: false,
                reason: "impassable_terrain",
            };
        }

        const previousPosition = {
            x: position.x,
            y: position.y,
            z: position.z,
        };

        this.spatialIndex.moveEntity(
            entityId,
            destination.x,
            destination.y,
            destination.z,
        );

        const result = {
            success: true,
            entityId,
            from: previousPosition,
            to: destination,
            mode,
            movementCost: movementProperties.cost,
        };

        this.eventBus?.emit("entity:moved", result);

        return result;
    }
}
