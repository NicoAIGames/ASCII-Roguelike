import test from "node:test";
import assert from "node:assert/strict";

import { EnemyArchetypeRegistry } from "../../src/systems/enemyArchetypeRegistry.js";

const caveRat = {
    id: "cave_rat",
    name: "Cave Rat",
    description: "A small underground rodent.",
    glyph: "r",
    maxHealth: 6,
    speed: 1.2,
    damageDice: { count: 1, sides: 3, bonus: 0 },
    behaviorId: "aggressive",
    tags: ["animal", "small"],
};

test("Registry starts empty", () => {
    const registry = new EnemyArchetypeRegistry();

    assert.equal(registry.size, 0);
});

test("Registry accepts initial definitions", () => {
    const registry = new EnemyArchetypeRegistry([caveRat]);

    assert.equal(registry.size, 1);
    assert.equal(registry.has("cave_rat"), true);
});

test("Registry retrieves enemy definitions", () => {
    const registry = new EnemyArchetypeRegistry([caveRat]);

    assert.deepEqual(registry.get("cave_rat"), caveRat);
});

test("Registry returns undefined for unknown IDs", () => {
    const registry = new EnemyArchetypeRegistry();

    assert.equal(registry.get("unknown"), undefined);
});

test("Registry registers additional enemy definitions", () => {
    const registry = new EnemyArchetypeRegistry();

    registry.register(caveRat);

    assert.equal(registry.has("cave_rat"), true);
});

test("Registry rejects duplicate IDs", () => {
    const registry = new EnemyArchetypeRegistry([caveRat]);

    assert.throws(() => registry.register(caveRat), /already registered/);
});

test("Registry rejects invalid maximum health", () => {
    assert.throws(
        () => new EnemyArchetypeRegistry([{ ...caveRat, maxHealth: 0 }]),
        RangeError,
    );
});

test("Registry rejects invalid speed", () => {
    assert.throws(
        () => new EnemyArchetypeRegistry([{ ...caveRat, speed: -1 }]),
        RangeError,
    );
});

test("Registry rejects invalid glyphs", () => {
    assert.throws(
        () => new EnemyArchetypeRegistry([{ ...caveRat, glyph: "rat" }]),
        TypeError,
    );
});

test("Registry rejects invalid damage dice", () => {
    assert.throws(
        () =>
            new EnemyArchetypeRegistry([
                {
                    ...caveRat,
                    damageDice: { count: 0, sides: 6 },
                },
            ]),
        RangeError,
    );
});

test("Registry rejects duplicate-free invalid tags", () => {
    assert.throws(
        () =>
            new EnemyArchetypeRegistry([{ ...caveRat, tags: ["animal", 123] }]),
        TypeError,
    );
});

test("Registry returns independent copies of definitions", () => {
    const registry = new EnemyArchetypeRegistry([caveRat]);

    const definition = registry.get("cave_rat");

    definition.damageDice.sides = 100;
    definition.tags.push("modified");

    const original = registry.get("cave_rat");

    assert.equal(original.damageDice.sides, 3);
    assert.deepEqual(original.tags, ["animal", "small"]);
});

test("Registry returns copies of all definitions", () => {
    const registry = new EnemyArchetypeRegistry([caveRat]);

    const definitions = registry.getAll();

    definitions[0].name = "Modified";

    assert.equal(registry.get("cave_rat").name, "Cave Rat");
});

test("Registry can unregister definitions", () => {
    const registry = new EnemyArchetypeRegistry([caveRat]);

    assert.equal(registry.unregister("cave_rat"), true);
    assert.equal(registry.has("cave_rat"), false);
});

test("Registry returns false when unregistering unknown IDs", () => {
    const registry = new EnemyArchetypeRegistry();

    assert.equal(registry.unregister("unknown"), false);
});

test("Registry rejects non-array initial definitions", () => {
    assert.throws(() => new EnemyArchetypeRegistry({}), TypeError);
});
