import test from "node:test";
import assert from "node:assert/strict";

import { DungeonGenerator } from "../../src/world/dungeonGenerator.js";

import { DungeonValidator } from "../../src/world/dungeonValidator.js";

const validator = new DungeonValidator();

function generate(seed) {
    return new DungeonGenerator({
        width: 70,
        height: 40,
        maxRooms: 12,
        seed,
    }).generate();
}

function getWorldSnapshot(world) {
    const snapshot = [];

    for (let y = 0; y < world.height; y++) {
        const row = [];

        for (let x = 0; x < world.width; x++) {
            row.push(world.getTile(x, y).terrainId);
        }

        snapshot.push(row);
    }

    return snapshot;
}

test("100 different seeds produce valid connected dungeons", () => {
    for (let i = 0; i < 100; i++) {
        const seed = 100000 + i;

        const dungeon = generate(seed);

        const result = validator.validate(dungeon);

        assert.equal(
            result.valid,
            true,
            `Seed ${seed} produced an invalid dungeon:\n` +
                result.errors.join("\n"),
        );
    }
});

test("the same seed always produces the same dungeon", () => {
    const seeds = [1, 42, 12345, 54321, 98765, 123456, 999999];

    for (const seed of seeds) {
        const first = generate(seed);
        const second = generate(seed);

        assert.deepEqual(
            getWorldSnapshot(first.world),
            getWorldSnapshot(second.world),
            `World terrain differs for seed ${seed}.`,
        );

        assert.deepEqual(
            first.rooms,
            second.rooms,
            `Room layouts differ for seed ${seed}.`,
        );

        assert.deepEqual(
            first.connections,
            second.connections,
            `Room connections differ for seed ${seed}.`,
        );

        assert.deepEqual(
            first.stairs,
            second.stairs,
            `Stair positions differ for seed ${seed}.`,
        );
    }
});

test("every generated staircase has matching terrain", () => {
    for (let i = 0; i < 100; i++) {
        const seed = 200000 + i;
        const { world, stairs } = generate(seed);

        assert.equal(
            world.getTile(stairs.up.x, stairs.up.y).terrainId,
            "stairs_up",
            `Upward stairs have incorrect terrain for seed ${seed}.`,
        );

        assert.equal(
            world.getTile(stairs.down.x, stairs.down.y).terrainId,
            "stairs_down",
            `Downward stairs have incorrect terrain for seed ${seed}.`,
        );
    }
});
