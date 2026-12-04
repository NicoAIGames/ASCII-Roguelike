import test from "node:test";
import assert from "node:assert/strict";

import { TerrainRegistry } from "../../src/world/terrainRegistry.js";

function createTerrain(overrides = {}) {
    return {
        id: "floor",
        name: "Floor",
        movement: {
            walkable: true,
            cost: 1,
        },
        vision: {
            opacity: 0,
        },
        tags: ["walkable", "interior"],
        ...overrides,
    };
}

test("terrain registry registers and retrieves definitions", () => {
    const registry = new TerrainRegistry();
    const definition = createTerrain();

    registry.register(definition);

    assert.equal(registry.has("floor"), true);
    assert.equal(registry.get("floor").name, "Floor");
});

test("terrain registry returns undefined for unknown IDs", () => {
    const registry = new TerrainRegistry();

    assert.equal(registry.get("unknown"), undefined);
    assert.equal(registry.has("unknown"), false);
});

test("terrain registry rejects duplicate IDs", () => {
    const registry = new TerrainRegistry();

    registry.register(createTerrain());

    assert.throws(
        () => registry.register(createTerrain()),
        /already registered/,
    );
});

test("terrain registry clones definitions before storing them", () => {
    const registry = new TerrainRegistry();
    const definition = createTerrain();

    registry.register(definition);

    definition.name = "Modified Floor";
    definition.movement.cost = 99;

    assert.equal(registry.get("floor").name, "Floor");
    assert.equal(registry.get("floor").movement.cost, 1);
});

test("terrain definitions are deeply frozen", () => {
    const registry = new TerrainRegistry();

    registry.register(createTerrain());

    const definition = registry.get("floor");

    assert.equal(Object.isFrozen(definition), true);
    assert.equal(Object.isFrozen(definition.movement), true);
    assert.equal(Object.isFrozen(definition.vision), true);
    assert.equal(Object.isFrozen(definition.tags), true);

    assert.throws(() => {
        definition.name = "Modified";
    }, TypeError);
});

test("terrain registry returns all registered definitions", () => {
    const registry = new TerrainRegistry();

    registry.register(createTerrain());

    registry.register(
        createTerrain({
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
        }),
    );

    assert.equal(registry.getAll().length, 2);
});

test("terrain registry rejects invalid movement properties", () => {
    const registry = new TerrainRegistry();

    assert.throws(
        () =>
            registry.register(
                createTerrain({
                    movement: {
                        walkable: "yes",
                        cost: 1,
                    },
                }),
            ),
        /walkable must be a boolean/,
    );

    assert.throws(
        () =>
            registry.register(
                createTerrain({
                    movement: {
                        walkable: true,
                        cost: 0,
                    },
                }),
            ),
        /greater than zero/,
    );
});

test("terrain registry rejects invalid vision properties", () => {
    const registry = new TerrainRegistry();

    assert.throws(
        () =>
            registry.register(
                createTerrain({
                    vision: {
                        opacity: 1.5,
                    },
                }),
            ),
        /between 0 and 1/,
    );
});

test("terrain registry rejects invalid terrain tags", () => {
    const registry = new TerrainRegistry();

    assert.throws(
        () =>
            registry.register(
                createTerrain({
                    tags: ["walkable", ""],
                }),
            ),
        /non-empty strings/,
    );
});

test("terrain registry requires a valid definition", () => {
    const registry = new TerrainRegistry();

    assert.throws(() => registry.register(null), /must be an object/);

    assert.throws(
        () =>
            registry.register({
                ...createTerrain(),
                id: "",
            }),
        /ID must be a non-empty string/,
    );
});
