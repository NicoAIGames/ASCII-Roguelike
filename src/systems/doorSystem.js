import { PositionComponent } from "../components/positionComponent.js";

export class DoorSystem {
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

    openDoor(entityId, dx, dy) {
        return this.changeDoorState(
            entityId,
            dx,
            dy,
            this.closedDoorTerrain,
            this.openDoorTerrain,
        );
    }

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
