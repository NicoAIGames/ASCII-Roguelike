import test from "node:test";
import assert from "node:assert/strict";

import { DungeonGenerator } from "../../src/world/dungeonGenerator.js";
import { DungeonValidator } from "../../src/world/dungeonValidator.js";

test("generated dungeons pass structural validation across multiple seeds", () => {
    const validator = new DungeonValidator();

    const seeds = [
        1, 2, 3, 4, 5, 10, 20, 30, 40, 50, 100, 200, 300, 400, 500, 12345,
        67890, 99999,
    ];

    for (const seed of seeds) {
        const generator = new DungeonGenerator({ seed });
        const dungeon = generator.generate();

        const result = validator.validate(dungeon);

        assert.equal(
            result.valid,
            true,
            `Dungeon generated with seed ${seed} failed validation:\n` +
                result.errors.join("\n"),
        );
    }
});
