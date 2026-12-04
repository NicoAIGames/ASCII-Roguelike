import { PositionComponent } from "../components/positionComponent.js";

/**
 * Handles opening and closing adjacent door tiles by transitioning terrain IDs
 * on the GridWorld while enforcing occupancy and bounds checks.
 */
export class DoorSystem {
    /**
     * @param {object} options
     * @param {object} options.entityManager - Entity registry used to resolve actor entities.
     * @param {object} options.spatialIndex - Spatial index backed by a GridWorld.
     * @param {string} [options.closedDoorTerrain="door"] - Terrain ID representing a closed door.
     * @param {string} [options.openDoorTerrain="open_door"] - Terrain ID representing an open door.
     */
    constructor({
        entityManager,
        spatialIndex,
        closedDoorTerrain = "door",
        openDoorTerrain = "open_door",
    }) {
        if (!entityManager || !spatialIndex) {
            throw new TypeError(
                "DoorSystem requires an EntityManager and SpatialIndex.",
            );
        }

        if (
            typeof closedDoorTerrain !== "string" ||
            !closedDoorTerrain.trim() ||
            typeof openDoorTerrain !== "string" ||
            !openDoorTerrain.trim() ||
            closedDoorTerrain === openDoorTerrain
        ) {
            throw new TypeError("Invalid door terrain IDs.");
        }

        const registry = spatialIndex.world;

        if (
            !registry ||
            typeof registry.getTile !== "function" ||
            typeof registry.setTerrain !== "function" ||
            typeof registry.isInBounds !== "function"
        ) {
            throw new TypeError(
                "DoorSystem requires a SpatialIndex with a GridWorld.",
            );
        }

        this.entityManager = entityManager;
        this.spatialIndex = spatialIndex;
        this.world = registry;

        this.closedDoorTerrain = closedDoorTerrain;
        this.openDoorTerrain = openDoorTerrain;
    }

    /**
     * Attempts to open a closed door at `(dx, dy)` relative to `entityId`.
     *
     * @param {number} entityId - Acting entity ID.
     * @param {number} dx - Horizontal offset in {-1, 0, 1}.
     * @param {number} dy - Vertical offset in {-1, 0, 1}.
     * @returns {object} Result with `success` and either transition metadata or failure `reason`.
     */
    openDoor(entityId, dx, dy) {
        return this.changeDoorState(
            entityId,
            dx,
            dy,
            this.closedDoorTerrain,
            this.openDoorTerrain,
        );
    }

    /**
     * Attempts to close an open door at `(dx, dy)` relative to `entityId`,
     * failing if the doorway tile is currently occupied by any entity.
     *
     * @param {number} entityId - Acting entity ID.
     * @param {number} dx - Horizontal offset in {-1, 0, 1}.
     * @param {number} dy - Vertical offset in {-1, 0, 1}.
     * @returns {object} Result with `success` and either transition metadata or failure `reason`.
     */
    closeDoor(entityId, dx, dy) {
        const result = this.getTarget(entityId, dx, dy);

        if (!result.success) {
            return result;
        }

        const { position, target } = result;

        if (target.terrainId !== this.openDoorTerrain) {
            return {
                success: false,
                reason: "no_open_door",
            };
        }

        // Prevent closing a door onto an entity standing in the doorway.
        const occupants = this.spatialIndex.getEntitiesAt(
            position.x + dx,
            position.y + dy,
            position.z,
        );

        if (occupants.length > 0) {
            return {
                success: false,
                reason: "occupied",
            };
        }

        this.world.setTerrain(
            position.x + dx,
            position.y + dy,
            this.closedDoorTerrain,
            position.z,
        );

        return {
            success: true,
            from: this.openDoorTerrain,
            to: this.closedDoorTerrain,
            doorPosition: {
                x: position.x + dx,
                y: position.y + dy,
                z: position.z,
            },
        };
    }

    /**
     * Transitions an adjacent door tile from `fromTerrain` to `toTerrain` if valid.
     *
     * @param {number} entityId - Acting entity ID.
     * @param {number} dx - Horizontal offset in {-1, 0, 1}.
     * @param {number} dy - Vertical offset in {-1, 0, 1}.
     * @param {string} fromTerrain - Expected current terrain ID.
     * @param {string} toTerrain - Target terrain ID after transition.
     * @returns {object} Transition outcome.
     */
    changeDoorState(entityId, dx, dy, fromTerrain, toTerrain) {
        const result = this.getTarget(entityId, dx, dy);

        if (!result.success) {
            return result;
        }

        const { position, target } = result;

        if (target.terrainId !== fromTerrain) {
            return {
                success: false,
                reason:
                    fromTerrain === this.closedDoorTerrain
                        ? "no_closed_door"
                        : "no_open_door",
            };
        }

        this.world.setTerrain(
            position.x + dx,
            position.y + dy,
            toTerrain,
            position.z,
        );

        return {
            success: true,
            from: fromTerrain,
            to: toTerrain,
            doorPosition: {
                x: position.x + dx,
                y: position.y + dy,
                z: position.z,
            },
        };
    }

    /**
     * Validates direction offsets, entity state, and bounds, then inspects the
     * terrain at the adjacent target coordinates.
     *
     * @param {number} entityId - Acting entity ID.
     * @param {number} dx - Horizontal offset in {-1, 0, 1}.
     * @param {number} dy - Vertical offset in {-1, 0, 1}.
     * @returns {object} Validation result with actor `position` and `target.terrainId` on success.
     */
    getTarget(entityId, dx, dy) {
        if (
            !Number.isInteger(dx) ||
            !Number.isInteger(dy) ||
            Math.abs(dx) > 1 ||
            Math.abs(dy) > 1 ||
            (dx === 0 && dy === 0)
        ) {
            return {
                success: false,
                reason: "invalid_direction",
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

        if (!position) {
            return {
                success: false,
                reason: "missing_position",
            };
        }

        const x = position.x + dx;
        const y = position.y + dy;

        if (!this.world.isInBounds(x, y, position.z)) {
            return {
                success: false,
                reason: "out_of_bounds",
            };
        }

        // Support both lightweight getTerrain() and full getTile() world adapters.
        const terrainId =
            typeof this.world.getTerrain === "function"
                ? this.world.getTerrain(x, y, position.z)
                : this.world.getTile(x, y, position.z)?.terrainId;

        return {
            success: true,
            position,
            target: { terrainId },
        };
    }
}
