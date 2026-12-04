import test from "node:test";
import assert from "node:assert/strict";

import { GridWorld } from "../../src/world/gridWorld.js";
import { SpatialIndex } from "../../src/world/spatialIndex.js";
import { TerrainRegistry } from "../../src/world/terrainRegistry.js";
import { EntityManager } from "../../src/ecs/entityManager.js";

import { PositionComponent } from "../../src/components/positionComponent.js";
import { MovementComponent } from "../../src/components/movementComponent.js";

import { MovementSystem } from "../../src/systems/movementSystem.js";
import { DoorSystem } from "../../src/systems/doorSystem.js";

const directions = [
    [-1, -1],
    [0, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
];

function createDoorWorld() {
    const world = new GridWorld(5, 5, 1, "floor");

    const terrainRegistry = new TerrainRegistry();

    for (const definition of [
        {
            id: "floor",
            name: "Floor",
            movement: { walkable: true, cost: 1 },
            vision: { opacity: 0 },
            tags: ["floor"],
        },
        {
            id: "door",
            name: "Closed Door",
            movement: { walkable: false, cost: 1 },
            vision: { opacity: 1 },
            tags: ["door"],
        },
        {
            id: "open_door",
            name: "Open Door",
            movement: { walkable: true, cost: 1 },
            vision: { opacity: 0 },
            tags: ["door", "open"],
        },
    ]) {
        terrainRegistry.register(definition);
    }

    const entityManager = new EntityManager();
    const spatialIndex = new SpatialIndex(world);

    const player = entityManager.createEntity("Player");

    player.addComponent(new PositionComponent(2, 2));
    player.addComponent(new MovementComponent({ modes: ["walk"] }));

    spatialIndex.addEntity(player);

    const doorSystem = new DoorSystem({
        entityManager,
        spatialIndex,
    });

    return {
        world,
        terrainRegistry,
        entityManager,
        spatialIndex,
        player,
        doorSystem,
    };
}

test("DoorSystem opens a closed door", () => {
    const { world, player, doorSystem } = createDoorWorld();

    world.setTerrain(3, 2, "door");

    const result = doorSystem.openDoor(player.id, 1, 0);

    assert.equal(result.success, true);
    assert.equal(world.getTile(3, 2).terrainId, "open_door");
});

test("DoorSystem closes an open door", () => {
    const { world, player, doorSystem } = createDoorWorld();

    world.setTerrain(3, 2, "open_door");

    const result = doorSystem.closeDoor(player.id, 1, 0);

    assert.equal(result.success, true);
    assert.equal(world.getTile(3, 2).terrainId, "door");
});

test("DoorSystem supports all eight adjacent directions", () => {
    const { world, player, doorSystem } = createDoorWorld();

    for (const [dx, dy] of directions) {
        world.setTerrain(2 + dx, 2 + dy, "door");
    }

    for (const [dx, dy] of directions) {
        const result = doorSystem.openDoor(player.id, dx, dy);

        assert.equal(result.success, true);
        assert.equal(world.getTile(2 + dx, 2 + dy).terrainId, "open_door");
    }
});

test("DoorSystem rejects closing a door occupied by an entity", () => {
    const { world, entityManager, spatialIndex, player, doorSystem } =
        createDoorWorld();

    world.setTerrain(3, 2, "open_door");

    const occupant = entityManager.createEntity("Occupant");

    occupant.addComponent(new PositionComponent(3, 2));
    spatialIndex.addEntity(occupant);

    const result = doorSystem.closeDoor(player.id, 1, 0);

    assert.equal(result.success, false);
    assert.equal(result.reason, "occupied");
    assert.equal(world.getTile(3, 2).terrainId, "open_door");
});

test("DoorSystem rejects opening a tile without a closed door", () => {
    const { player, doorSystem } = createDoorWorld();

    const result = doorSystem.openDoor(player.id, 1, 0);

    assert.equal(result.success, false);
    assert.equal(result.reason, "no_closed_door");
});

test("DoorSystem rejects invalid directions", () => {
    const { player, doorSystem } = createDoorWorld();

    const result = doorSystem.openDoor(player.id, 2, 0);

    assert.equal(result.success, false);
    assert.equal(result.reason, "invalid_direction");
});

test("Movement cannot automatically open a closed door", () => {
    const { world, terrainRegistry, player, spatialIndex, entityManager } =
        createDoorWorld();

    world.setTerrain(3, 2, "door");

    const movementSystem = new MovementSystem({
        entityManager,
        spatialIndex,
        terrainRegistry,
    });

    const result = movementSystem.moveEntity(player.id, 1, 0);

    assert.equal(result.success, false);
    assert.equal(result.reason, "impassable_terrain");
    assert.equal(world.getTile(3, 2).terrainId, "door");
});

test("Movement can pass through an open door", () => {
    const { world, terrainRegistry, player, spatialIndex, entityManager } =
        createDoorWorld();

    world.setTerrain(3, 2, "open_door");

    const movementSystem = new MovementSystem({
        entityManager,
        spatialIndex,
        terrainRegistry,
    });

    const result = movementSystem.moveEntity(player.id, 1, 0);

    assert.equal(result.success, true);

    const position = player.getComponent(PositionComponent);

    assert.equal(position.x, 3);
    assert.equal(position.y, 2);
});
