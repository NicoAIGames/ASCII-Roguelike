import { DungeonGenerator, DUNGEON_TERRAIN } from "./dungeonGenerator.js";

import { SpatialIndex } from "./spatialIndex.js";
import { EnemySpawner } from "../systems/enemySpawner.js";

/**
 * Generates and populates a single dungeon floor using deterministic layout and
 * enemy-spawning seeds, returning its `GridWorld`, `SpatialIndex`, rooms, and stairs.
 */
export function createDungeonLevel({
    depth,
    seeds,
    entityManager,
    enemyFactory,
    generation = {},
    enemyCounts = {
        cave_rat: 8,
        cave_bat: 5,
    },
}) {
    if (!Number.isInteger(depth) || depth < 1) {
        throw new RangeError("Dungeon depth must be a positive integer.");
    }

    if (
        !seeds ||
        typeof seeds.layout !== "string" ||
        typeof seeds.enemies !== "string"
    ) {
        throw new TypeError("Dungeon level requires layout and enemy seeds.");
    }

    if (!entityManager || !enemyFactory) {
        throw new TypeError(
            "Dungeon level requires an EntityManager and EnemyFactory.",
        );
    }

    // Generate the floor layout using its dedicated seed.
    const generator = new DungeonGenerator({
        ...generation,
        seed: seeds.layout,
    });

    const { world, rooms, stairs } = generator.generate();

    // The first floor is the dungeon entrance.
    // Remove the ascending stairs placed by the generator.
    if (depth === 1 && stairs.up) {
        world.setTerrain(
            stairs.up.x,
            stairs.up.y,
            DUNGEON_TERRAIN.FLOOR,
            stairs.up.z ?? 0,
        );

        stairs.up = null;
    }

    // Every floor owns its own spatial index.
    const spatialIndex = new SpatialIndex(world);

    // Spawn enemies using an independent deterministic seed.
    const enemySpawner = new EnemySpawner({
        entityManager,
        spatialIndex,
        enemyFactory,
        seed: seeds.enemies,
    });

    const enemies = enemySpawner.spawnEnemies({
        rooms,
        counts: enemyCounts,
        z: 0,
    });

    return {
        depth,
        world,
        spatialIndex,
        rooms,
        stairs,
        enemies,
        groundItems: new Map(),
        exploredTiles: new Set(),
    };
}
