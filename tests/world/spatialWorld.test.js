import test from "node:test";
import assert from "node:assert/strict";

import { GridWorld } from "../../src/world/gridWorld.js";
import { SpatialIndex } from "../../src/world/spatialIndex.js";
import { EntityManager } from "../../src/ecs/entityManager.js";
import { PositionComponent } from "../../src/components/positionComponent.js";

function createWorld() {
    const world = new GridWorld(10, 10);
    const spatialIndex = new SpatialIndex(world);
    const entityManager = new EntityManager();

    return { world, spatialIndex, entityManager };
}

function createPositionedEntity(entityManager, x, y, z = 0) {
    const entity = entityManager.createEntity("Test entity");
    entity.addComponent(new PositionComponent(x, y, z));
    return entity;
}

test("world creates tiles with default terrain", () => {
    const world = new GridWorld(5, 4);

    assert.equal(world.getTile(2, 3).terrainId, "floor");
    assert.equal(world.width, 5);
    assert.equal(world.height, 4);
});

test("world rejects out-of-bounds tile access", () => {
    const world = new GridWorld(5, 5);

    assert.equal(world.getTile(-1, 0), null);
    assert.equal(world.getTile(5, 0), null);
    assert.equal(world.getTile(0, 0, 1), null);
});

test("terrain can be changed", () => {
    const world = new GridWorld(5, 5);

    world.setTerrain(2, 2, "wall");

    assert.equal(world.getTile(2, 2).terrainId, "wall");
});

test("tile data can be stored without exposing internal state", () => {
    const world = new GridWorld(5, 5);

    world.setTileData(1, 1, "temperature", 35);

    const tile = world.getTile(1, 1);
    tile.data.temperature = 999;

    assert.equal(world.getTile(1, 1).data.temperature, 35);
});

test("world returns cardinal and diagonal neighbors", () => {
    const world = new GridWorld(5, 5);

    assert.equal(world.getNeighbors(2, 2).length, 4);
    assert.equal(world.getNeighbors(2, 2, 0, true).length, 8);
    assert.equal(world.getNeighbors(0, 0).length, 2);
});

test("spatial index adds and finds entities", () => {
    const { spatialIndex, entityManager } = createWorld();

    const entity = createPositionedEntity(entityManager, 3, 4);

    spatialIndex.addEntity(entity);

    assert.deepEqual(spatialIndex.getEntitiesAt(3, 4), [entity.id]);
});

test("multiple entities can occupy the same tile", () => {
    const { spatialIndex, entityManager } = createWorld();

    const first = createPositionedEntity(entityManager, 2, 2);
    const second = createPositionedEntity(entityManager, 2, 2);

    spatialIndex.addEntity(first);
    spatialIndex.addEntity(second);

    assert.deepEqual(
        new Set(spatialIndex.getEntitiesAt(2, 2)),
        new Set([first.id, second.id]),
    );
});

test("moving an entity updates its indexed position", () => {
    const { spatialIndex, entityManager } = createWorld();

    const entity = createPositionedEntity(entityManager, 1, 1);
    spatialIndex.addEntity(entity);

    assert.equal(spatialIndex.moveEntity(entity.id, 5, 6), true);
    assert.deepEqual(spatialIndex.getEntitiesAt(1, 1), []);
    assert.deepEqual(spatialIndex.getEntitiesAt(5, 6), [entity.id]);
    assert.deepEqual(spatialIndex.getPosition(entity.id), { x: 5, y: 6, z: 0 });
});

test("spatial index removes entities", () => {
    const { spatialIndex, entityManager } = createWorld();

    const entity = createPositionedEntity(entityManager, 3, 3);
    spatialIndex.addEntity(entity);

    assert.equal(spatialIndex.removeEntity(entity.id), true);
    assert.deepEqual(spatialIndex.getEntitiesAt(3, 3), []);
    assert.equal(spatialIndex.getPosition(entity.id), null);
});

test("spatial index finds entities within a radius", () => {
    const { spatialIndex, entityManager } = createWorld();

    const near = createPositionedEntity(entityManager, 2, 2);
    const far = createPositionedEntity(entityManager, 8, 8);

    spatialIndex.addEntity(near);
    spatialIndex.addEntity(far);

    assert.deepEqual(spatialIndex.getEntitiesInRadius(2, 2, 2), [near.id]);
});

test("spatial index rejects invalid positions", () => {
    const { spatialIndex, entityManager } = createWorld();

    const entity = createPositionedEntity(entityManager, 2, 2);
    spatialIndex.addEntity(entity);

    assert.throws(
        () => spatialIndex.moveEntity(entity.id, 20, 20),
        /outside the world/,
    );
});

test("spatial index rejects duplicate registration", () => {
    const { spatialIndex, entityManager } = createWorld();

    const entity = createPositionedEntity(entityManager, 2, 2);

    spatialIndex.addEntity(entity);

    assert.throws(() => spatialIndex.addEntity(entity), /already indexed/);
});

test("moving an entity synchronizes its PositionComponent", () => {
    const { spatialIndex, entityManager } = createWorld();

    const entity = createPositionedEntity(entityManager, 1, 1);
    spatialIndex.addEntity(entity);

    spatialIndex.moveEntity(entity.id, 5, 6);

    const position = entity.getComponent(PositionComponent);

    assert.equal(position.x, 5);
    assert.equal(position.y, 6);
    assert.equal(position.z, 0);
});

test("moving an entity to the same tile preserves its position", () => {
    const { spatialIndex, entityManager } = createWorld();

    const entity = createPositionedEntity(entityManager, 3, 4);
    spatialIndex.addEntity(entity);

    assert.equal(spatialIndex.moveEntity(entity.id, 3, 4), true);

    assert.deepEqual(
        entity.getComponent(PositionComponent),
        new PositionComponent(3, 4),
    );

    assert.deepEqual(spatialIndex.getEntitiesAt(3, 4), [entity.id]);
});

test("removing an entity also removes its internal reference", () => {
    const { spatialIndex, entityManager } = createWorld();

    const entity = createPositionedEntity(entityManager, 2, 2);
    spatialIndex.addEntity(entity);

    assert.equal(spatialIndex.removeEntity(entity.id), true);

    assert.equal(spatialIndex.entityById.has(entity.id), false);
});
