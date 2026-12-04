import test from "node:test";
import assert from "node:assert/strict";

import { DungeonLevelManager } from "../../src/world/dungeonLevelManager.js";

function createTestManager() {
    const calls = [];

    const manager = new DungeonLevelManager({
        worldSeed: "00000000000000000000000000000001",

        createLevel({ depth, seeds }) {
            calls.push(depth);

            const world = {
                getTile() {
                    return { terrainId: "floor" };
                },

                isInBounds() {
                    return true;
                },
            };

            const spatialIndex = {
                world,
                addEntity() {},
                removeEntity() {},
            };

            return {
                world,
                spatialIndex,

                stairs: {
                    up: depth === 1 ? null : { x: depth + 1, y: 2, z: 0 },

                    down: { x: depth + 2, y: 3, z: 0 },
                },

                seeds,
            };
        },
    });

    return { manager, calls };
}

test("floors are generated in ascending order", () => {
    const { manager, calls } = createTestManager();

    manager.getOrCreateLevel(3);

    assert.deepEqual(calls, [1, 2, 3]);
    assert.deepEqual(manager.getVisitedDepths(), [1, 2, 3]);
});

test("adjacent floors have reciprocal stair connections", () => {
    const { manager } = createTestManager();

    const upper = manager.getOrCreateLevel(1);
    const lower = manager.getOrCreateLevel(2);

    assert.ok(upper.stairLinks.down);
    assert.ok(lower.stairLinks.up);

    assert.equal(upper.stairLinks.down, lower.stairLinks.up);

    assert.deepEqual(upper.stairLinks.down.upperPosition, upper.stairs.down);

    assert.deepEqual(upper.stairLinks.down.lowerPosition, lower.stairs.up);
});

test("stair destinations point to the correct floor and position", () => {
    const { manager } = createTestManager();

    manager.getOrCreateLevel(2);

    assert.deepEqual(manager.getStairDestination(1, "down"), {
        depth: 2,
        position: { x: 3, y: 2, z: 0 },
    });

    assert.deepEqual(manager.getStairDestination(2, "up"), {
        depth: 1,
        position: { x: 3, y: 3, z: 0 },
    });
});

test("the entrance floor has no upward staircase", () => {
    const { manager } = createTestManager();

    const level = manager.getOrCreateLevel(1);

    assert.equal(level.stairs.up, null);
    assert.equal(level.stairLinks.up, null);
    assert.equal(manager.getStairDestination(1, "up"), null);
});

test("revisiting a floor preserves its state and connections", () => {
    const { manager, calls } = createTestManager();

    const firstVisit = manager.getOrCreateLevel(2);
    firstVisit.exploredTiles.add("10,10");

    const connection = firstVisit.stairLinks.up;

    const secondVisit = manager.getOrCreateLevel(2);

    assert.equal(firstVisit, secondVisit);
    assert.equal(secondVisit.exploredTiles.has("10,10"), true);
    assert.equal(secondVisit.stairLinks.up, connection);

    assert.deepEqual(calls, [1, 2]);
});

test("generating floors in a different request order preserves connections", () => {
    const first = createTestManager();
    const second = createTestManager();

    first.manager.getOrCreateLevel(3);

    second.manager.getOrCreateLevel(1);
    second.manager.getOrCreateLevel(3);

    for (let depth = 1; depth < 3; depth++) {
        assert.deepEqual(
            first.manager.getStairConnection(depth, "down"),
            second.manager.getStairConnection(depth, "down"),
        );
    }
});
