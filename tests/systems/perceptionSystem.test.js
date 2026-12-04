import test from "node:test";
import assert from "node:assert/strict";

import { GridWorld } from "../../src/world/gridWorld.js";
import { SpatialIndex } from "../../src/world/spatialIndex.js";
import { TerrainRegistry } from "../../src/world/terrainRegistry.js";
import { PerceptionSystem } from "../../src/systems/perceptionSystem.js";

function createSetup() {
    const world = new GridWorld(10, 10);
    const spatialIndex = new SpatialIndex(world);
    const terrainRegistry = new TerrainRegistry();

    terrainRegistry.register({
        id: "floor",
        name: "Floor",
        movement: { walkable: true, cost: 100 },
        vision: { opacity: 0 },
        tags: [],
    });

    terrainRegistry.register({
        id: "wall",
        name: "Wall",
        movement: { walkable: false, cost: 100 },
        vision: { opacity: 1 },
        tags: [],
    });

    terrainRegistry.register({
        id: "door",
        name: "Closed Door",
        movement: { walkable: false, cost: 100 },
        vision: { opacity: 1 },
        tags: ["door"],
    });

    terrainRegistry.register({
        id: "open_door",
        name: "Open Door",
        movement: { walkable: true, cost: 100 },
        vision: { opacity: 0 },
        tags: ["door"],
    });

    const perceptionSystem = new PerceptionSystem({
        spatialIndex,
        terrainRegistry,
    });

    return { world, perceptionSystem };
}

test("vision can pass through transparent terrain", () => {
    const { perceptionSystem } = createSetup();

    assert.equal(
        perceptionSystem.canSee({ x: 1, y: 1, z: 0 }, { x: 5, y: 1, z: 0 }, 8),
        true,
    );
});

test("opaque walls block vision beyond themselves", () => {
    const { world, perceptionSystem } = createSetup();

    world.setTerrain(3, 1, "wall");

    assert.equal(
        perceptionSystem.canSee({ x: 1, y: 1, z: 0 }, { x: 3, y: 1, z: 0 }, 8),
        true,
    );

    assert.equal(
        perceptionSystem.canSee({ x: 1, y: 1, z: 0 }, { x: 5, y: 1, z: 0 }, 8),
        false,
    );
});

test("closed doors block vision but open doors do not", () => {
    const { world, perceptionSystem } = createSetup();

    world.setTerrain(3, 1, "door");

    const observer = { x: 1, y: 1, z: 0 };
    const target = { x: 5, y: 1, z: 0 };

    assert.equal(perceptionSystem.canSee(observer, target, 8), false);

    world.setTerrain(3, 1, "open_door");

    assert.equal(perceptionSystem.canSee(observer, target, 8), true);
});

test("vision respects its range", () => {
    const { perceptionSystem } = createSetup();

    assert.equal(
        perceptionSystem.canSee({ x: 1, y: 1, z: 0 }, { x: 5, y: 1, z: 0 }, 3),
        false,
    );
});

test("visible tiles include opaque walls but not tiles behind them", () => {
    const { world, perceptionSystem } = createSetup();

    world.setTerrain(3, 1, "wall");

    const visible = perceptionSystem.getVisibleTiles({ x: 1, y: 1, z: 0 }, 8);

    assert.equal(visible.has("3,1,0"), true);
    assert.equal(visible.has("4,1,0"), false);
});
