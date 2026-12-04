import test from "node:test";
import assert from "node:assert/strict";

import { GridWorld } from "../../src/world/gridWorld.js";
import { SpatialIndex } from "../../src/world/spatialIndex.js";
import { EntityManager } from "../../src/ecs/entityManager.js";
import { PositionComponent } from "../../src/components/positionComponent.js";
import { EnemyComponent } from "../../src/components/enemyComponent.js";

import { EnemyArchetypeRegistry } from "../../src/systems/enemyArchetypeRegistry.js";
import { EnemyFactory } from "../../src/systems/enemyFactory.js";
import { EnemySpawner } from "../../src/systems/enemySpawner.js";

function createSetup(seed = 1) {
    const world = new GridWorld(12, 12, 1, "wall");

    const room = {
        x: 1,
        y: 1,
        width: 10,
        height: 10,
    };

    for (let y = room.y; y < room.y + room.height; y++) {
        for (let x = room.x; x < room.x + room.width; x++) {
            world.setTerrain(x, y, "floor");
        }
    }

    const entityManager = new EntityManager();
    const spatialIndex = new SpatialIndex(world);

    const player = entityManager.createEntity("Player");
    player.addComponent(new PositionComponent(5, 5));
    spatialIndex.addEntity(player);

    const registry = new EnemyArchetypeRegistry([
        {
            id: "cave_rat",
            name: "Cave Rat",
            glyph: "r",
            maxHealth: 6,
            speed: 1.2,
            damageDice: { count: 1, sides: 3 },
            tags: ["animal"],
        },
        {
            id: "cave_bat",
            name: "Cave Bat",
            glyph: "b",
            maxHealth: 4,
            speed: 1.5,
            damageDice: { count: 1, sides: 2 },
            tags: ["animal", "flying"],
        },
    ]);

    const factory = new EnemyFactory(entityManager, registry);

    const spawner = new EnemySpawner({
        entityManager,
        spatialIndex,
        enemyFactory: factory,
        seed,
    });

    return {
        world,
        room,
        entityManager,
        spatialIndex,
        player,
        registry,
        spawner,
    };
}

test("spawns the requested number of each enemy archetype", () => {
    const { room, entityManager, spawner } = createSetup();

    const spawned = spawner.spawnEnemies({
        rooms: [room],
        counts: {
            cave_rat: 4,
            cave_bat: 3,
        },
    });

    assert.equal(spawned.length, 7);

    assert.equal(
        spawned.filter(
            (entity) =>
                entity.getComponent(EnemyComponent).archetypeId === "cave_rat",
        ).length,
        4,
    );

    assert.equal(
        spawned.filter(
            (entity) =>
                entity.getComponent(EnemyComponent).archetypeId === "cave_bat",
        ).length,
        3,
    );

    assert.equal(entityManager.getAllEntities().length, 8);
});

test("does not spawn enemies on the player's tile", () => {
    const { room, player, spawner } = createSetup();

    const spawned = spawner.spawnEnemies({
        rooms: [room],
        counts: { cave_rat: 20 },
    });

    const playerPosition = player.getComponent(PositionComponent);

    for (const enemy of spawned) {
        const position = enemy.getComponent(PositionComponent);

        assert.notDeepEqual(
            { x: position.x, y: position.y },
            { x: playerPosition.x, y: playerPosition.y },
        );
    }
});

test("does not spawn on occupied tiles", () => {
    const { room, entityManager, spatialIndex, spawner } = createSetup();

    const occupiedEntity = entityManager.createEntity("Other Entity");
    occupiedEntity.addComponent(new PositionComponent(2, 2));
    spatialIndex.addEntity(occupiedEntity);

    const spawned = spawner.spawnEnemies({
        rooms: [room],
        counts: { cave_rat: 20 },
    });

    for (const enemy of spawned) {
        const position = enemy.getComponent(PositionComponent);

        assert.notDeepEqual({ x: position.x, y: position.y }, { x: 2, y: 2 });
    }
});

test("only spawns on ordinary floor tiles", () => {
    const { world, room, spawner } = createSetup();

    world.setTerrain(2, 2, "door");
    world.setTerrain(3, 2, "stairs_up");
    world.setTerrain(4, 2, "stairs_down");
    world.setTerrain(5, 2, "wall");

    const spawned = spawner.spawnEnemies({
        rooms: [room],
        counts: { cave_rat: 30 },
    });

    for (const enemy of spawned) {
        const position = enemy.getComponent(PositionComponent);

        assert.equal(world.getTile(position.x, position.y).terrainId, "floor");
    }
});

test("uses the same placements when given the same seed and dungeon", () => {
    const first = createSetup(123);
    const second = createSetup(123);

    const firstSpawned = first.spawner.spawnEnemies({
        rooms: [first.room],
        counts: { cave_rat: 5, cave_bat: 4 },
    });

    const secondSpawned = second.spawner.spawnEnemies({
        rooms: [second.room],
        counts: { cave_rat: 5, cave_bat: 4 },
    });

    const getPositions = (entities) =>
        entities.map((entity) => {
            const position = entity.getComponent(PositionComponent);
            return [position.x, position.y, position.z];
        });

    assert.deepEqual(getPositions(firstSpawned), getPositions(secondSpawned));
});

test("rejects negative enemy counts", () => {
    const { room, spawner } = createSetup();

    assert.throws(
        () =>
            spawner.spawnEnemies({
                rooms: [room],
                counts: { cave_rat: -1 },
            }),
        RangeError,
    );
});

test("rejects non-integer enemy counts", () => {
    const { room, spawner } = createSetup();

    assert.throws(
        () =>
            spawner.spawnEnemies({
                rooms: [room],
                counts: { cave_rat: 1.5 },
            }),
        RangeError,
    );
});

test("does not partially spawn when there are insufficient floor tiles", () => {
    const { room, entityManager, spawner } = createSetup();

    assert.throws(
        () =>
            spawner.spawnEnemies({
                rooms: [room],
                counts: { cave_rat: 200 },
            }),
        /Not enough available floor tiles/,
    );

    assert.equal(entityManager.getAllEntities().length, 1);
});
