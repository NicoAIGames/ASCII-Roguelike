import test from "node:test";
import assert from "node:assert/strict";

import { EntityManager } from "../../src/ecs/entityManager.js";
import { PositionComponent } from "../../src/components/positionComponent.js";
import { MovementComponent } from "../../src/components/movementComponent.js";
import { GridWorld } from "../../src/world/gridWorld.js";
import { SpatialIndex } from "../../src/world/spatialIndex.js";
import { TerrainRegistry } from "../../src/world/terrainRegistry.js";
import { MovementSystem } from "../../src/systems/movementSystem.js";
import { EventBus } from "../../src/core/eventBus.js";

function createMovementContext({ x = 2, y = 2, modes = ["walk"] } = {}) {
    const world = new GridWorld(10, 10, 1, "floor");
    const entityManager = new EntityManager();
    const spatialIndex = new SpatialIndex(world);
    const terrainRegistry = new TerrainRegistry();
    const eventBus = new EventBus();

    terrainRegistry.register({
        id: "floor",
        name: "Floor",
        movement: {
            walkable: true,
            cost: 1,
        },
        vision: {
            opacity: 0,
        },
        tags: ["walkable"],
    });

    terrainRegistry.register({
        id: "wall",
        name: "Wall",
        movement: {
            walkable: false,
            cost: 1,
        },
        vision: {
            opacity: 1,
        },
        tags: ["solid"],
    });

    terrainRegistry.register({
        id: "water",
        name: "Water",
        movement: {
            walkable: false,
            cost: 2,
            allowedModes: ["swim"],
        },
        vision: {
            opacity: 0,
        },
        tags: ["liquid"],
    });

    const entity = entityManager.createEntity("Test entity");

    entity.addComponent(new PositionComponent(x, y));
    entity.addComponent(new MovementComponent({ modes }));

    spatialIndex.addEntity(entity);

    const movementSystem = new MovementSystem({
        entityManager,
        spatialIndex,
        terrainRegistry,
        eventBus,
    });

    return {
        world,
        entity,
        entityManager,
        spatialIndex,
        terrainRegistry,
        eventBus,
        movementSystem,
    };
}

test("entity moves across walkable terrain", () => {
    const { entity, spatialIndex, movementSystem } = createMovementContext();

    const result = movementSystem.moveEntity(entity.id, 1, 0);

    assert.equal(result.success, true);
    assert.deepEqual(spatialIndex.getPosition(entity.id), { x: 3, y: 2, z: 0 });
});

test("movement updates the entity position component", () => {
    const { entity, movementSystem } = createMovementContext();

    movementSystem.moveEntity(entity.id, 0, 1);

    const position = entity.getComponent(PositionComponent);

    assert.equal(position.x, 2);
    assert.equal(position.y, 3);
});

test("entity cannot walk through walls", () => {
    const { entity, world, movementSystem } = createMovementContext();

    world.setTerrain(3, 2, "wall");

    const result = movementSystem.moveEntity(entity.id, 1, 0);

    assert.equal(result.success, false);
    assert.equal(result.reason, "impassable_terrain");
    assert.equal(entity.getComponent(PositionComponent).x, 2);
});

test("entity cannot move outside the world", () => {
    const { entity, movementSystem } = createMovementContext({ x: 0, y: 0 });

    const result = movementSystem.moveEntity(entity.id, -1, 0);

    assert.equal(result.success, false);
    assert.equal(result.reason, "out_of_bounds");
});

test("movement rejects invalid movement distances", () => {
    const { entity, movementSystem } = createMovementContext();

    for (const [dx, dy] of [
        [0, 0],
        [2, 0],
        [0, -2],
        [1.5, 0],
    ]) {
        const result = movementSystem.moveEntity(entity.id, dx, dy);

        assert.equal(result.success, false);
        assert.equal(result.reason, "invalid_movement");
    }
});

test("entity cannot use an unsupported movement mode", () => {
    const { entity, movementSystem } = createMovementContext();

    const result = movementSystem.moveEntity(entity.id, 1, 0, { mode: "fly" });

    assert.equal(result.success, false);
    assert.equal(result.reason, "unsupported_movement_mode");
});

test("entity can use an available movement mode", () => {
    const { entity, world, movementSystem } = createMovementContext({
        modes: ["walk", "swim"],
    });

    world.setTerrain(3, 2, "water");

    const result = movementSystem.moveEntity(entity.id, 1, 0, { mode: "swim" });

    assert.equal(result.success, true);
    assert.equal(result.movementCost, 2);
});

test("successful movement emits an event", () => {
    const { entity, eventBus, movementSystem } = createMovementContext();

    let receivedEvent = null;

    eventBus.on("entity:moved", (data) => {
        receivedEvent = data;
    });

    movementSystem.moveEntity(entity.id, 1, 0);

    assert.equal(receivedEvent.entityId, entity.id);
    assert.deepEqual(receivedEvent.from, { x: 2, y: 2, z: 0 });
    assert.deepEqual(receivedEvent.to, { x: 3, y: 2, z: 0 });
});

test("failed movement does not emit an event", () => {
    const { entity, eventBus, movementSystem } = createMovementContext();

    let eventCount = 0;

    eventBus.on("entity:moved", () => {
        eventCount++;
    });

    movementSystem.moveEntity(entity.id, 2, 0);

    assert.equal(eventCount, 0);
});

test("movement reports missing entities", () => {
    const { movementSystem } = createMovementContext();

    const result = movementSystem.moveEntity(999, 1, 0);

    assert.equal(result.success, false);
    assert.equal(result.reason, "entity_not_found");
});
