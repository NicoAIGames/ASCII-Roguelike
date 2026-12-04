import test from "node:test";
import assert from "node:assert/strict";

import { createDungeonLevel } from "../../src/world/dungeonLevelFactory.js";

import { DungeonLevelManager } from "../../src/world/dungeonLevelManager.js";

import { EntityManager } from "../../src/ecs/entityManager.js";

import { deriveSeed } from "../../src/world/seededRandom.js";

import { DUNGEON_TERRAIN } from "../../src/world/dungeonGenerator.js";

function createDependencies() {
    return {
        entityManager: new EntityManager(),

        // No enemies are spawned in these tests.
        // The real spawner is still constructed and exercised.
        enemyFactory: {
            createEnemy() {
                throw new Error("No enemies should be spawned in this test.");
            },
        },
    };
}

function createSeeds(worldSeed, depth) {
    return {
        layout: deriveSeed(worldSeed, "level", depth, "layout"),

        enemies: deriveSeed(worldSeed, "level", depth, "enemies"),

        items: deriveSeed(worldSeed, "level", depth, "items"),

        features: deriveSeed(worldSeed, "level", depth, "features"),
    };
}

function createLevel(depth, dependencies, worldSeed) {
    return createDungeonLevel({
        depth,
        seeds: createSeeds(worldSeed, depth),
        ...dependencies,
        enemyCounts: {},
        generation: {
            width: 70,
            height: 40,
            maxRooms: 12,
        },
    });
}

test("creates a real GridWorld and matching SpatialIndex", () => {
    const dependencies = createDependencies();

    const level = createLevel(
        1,
        dependencies,
        "1234567890abcdef1234567890abcdef",
    );

    assert.ok(level.world);
    assert.ok(level.spatialIndex);

    assert.strictEqual(level.spatialIndex.world, level.world);

    assert.equal(level.depth, 1);
    assert.ok(Array.isArray(level.rooms));
    assert.ok(level.rooms.length > 0);
});

test("first floor has no ascending stairs", () => {
    const dependencies = createDependencies();

    const level = createLevel(
        1,
        dependencies,
        "1234567890abcdef1234567890abcdef",
    );

    assert.equal(level.stairs.up, null);
    assert.ok(level.stairs.down);

    const downTile = level.world.getTile(
        level.stairs.down.x,
        level.stairs.down.y,
        level.stairs.down.z ?? 0,
    );

    assert.equal(downTile.terrainId, DUNGEON_TERRAIN.STAIRS_DOWN);
});

test("later floors have both ascending and descending stairs", () => {
    const dependencies = createDependencies();

    const level = createLevel(
        2,
        dependencies,
        "1234567890abcdef1234567890abcdef",
    );

    assert.ok(level.stairs.up);
    assert.ok(level.stairs.down);

    const upTile = level.world.getTile(
        level.stairs.up.x,
        level.stairs.up.y,
        level.stairs.up.z ?? 0,
    );

    const downTile = level.world.getTile(
        level.stairs.down.x,
        level.stairs.down.y,
        level.stairs.down.z ?? 0,
    );

    assert.equal(upTile.terrainId, DUNGEON_TERRAIN.STAIRS_UP);

    assert.equal(downTile.terrainId, DUNGEON_TERRAIN.STAIRS_DOWN);
});

test("same world seed and floor number produce the same layout", () => {
    const worldSeed = "1234567890abcdef1234567890abcdef";

    const first = createLevel(2, createDependencies(), worldSeed);

    const second = createLevel(2, createDependencies(), worldSeed);

    assert.equal(first.world.width, second.world.width);
    assert.equal(first.world.height, second.world.height);

    for (let y = 0; y < first.world.height; y++) {
        for (let x = 0; x < first.world.width; x++) {
            const firstTile = first.world.getTile(x, y, 0);
            const secondTile = second.world.getTile(x, y, 0);

            assert.equal(
                firstTile.terrainId,
                secondTile.terrainId,
                `Different terrain at (${x}, ${y})`,
            );
        }
    }

    assert.deepEqual(first.rooms, second.rooms);
    assert.deepEqual(first.stairs, second.stairs);
});

test("different floor numbers produce independent layouts", () => {
    const dependencies = createDependencies();
    const worldSeed = "1234567890abcdef1234567890abcdef";

    const first = createLevel(1, dependencies, worldSeed);
    const second = createLevel(2, dependencies, worldSeed);

    assert.notStrictEqual(first.world, second.world);
    assert.notStrictEqual(first.spatialIndex, second.spatialIndex);

    assert.notDeepEqual(first.rooms, second.rooms);
});

test("level manager preserves generated floors", () => {
    const dependencies = createDependencies();
    const worldSeed = "1234567890abcdef1234567890abcdef";

    const manager = new DungeonLevelManager({
        worldSeed,

        createLevel({ depth, seeds }) {
            return createDungeonLevel({
                depth,
                seeds,
                ...dependencies,
                enemyCounts: {},
                generation: {
                    width: 70,
                    height: 40,
                    maxRooms: 12,
                },
            });
        },
    });

    const firstVisit = manager.activateLevel(1);

    firstVisit.world.setTerrain(1, 1, "test_modification");

    firstVisit.exploredTiles.add("1,1,0");

    manager.activateLevel(2);

    const revisit = manager.activateLevel(1);

    assert.strictEqual(firstVisit, revisit);

    assert.equal(revisit.world.getTile(1, 1, 0).terrainId, "test_modification");

    assert.equal(revisit.exploredTiles.has("1,1,0"), true);
});
