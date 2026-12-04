import { SeededRandom, normalizeSeed } from "../world/seededRandom.js";

/**
 * Deterministically populates dungeon rooms with enemy entities using a seeded
 * PRNG, selecting unoccupied floor tiles and registering spawns in SpatialIndex.
 */
export class EnemySpawner {
    /**
     * @param {object} options
     * @param {object} options.entityManager - Entity registry/manager.
     * @param {object} options.spatialIndex - Spatial index tracking occupied tiles and GridWorld.
     * @param {import("./enemyFactory.js").EnemyFactory} options.enemyFactory - Factory creating enemies by archetype.
     * @param {number|string} [options.seed=1] - Seed for deterministic spawn placement.
     */
    constructor({ entityManager, spatialIndex, enemyFactory, seed = 1 }) {
        if (
            !entityManager ||
            typeof entityManager.getAllEntities !== "function"
        ) {
            throw new TypeError("A valid EntityManager is required.");
        }

        if (
            !spatialIndex ||
            typeof spatialIndex.getEntitiesAt !== "function" ||
            typeof spatialIndex.addEntity !== "function" ||
            !spatialIndex.world
        ) {
            throw new TypeError("A valid SpatialIndex is required.");
        }

        if (!enemyFactory || typeof enemyFactory.createEnemy !== "function") {
            throw new TypeError("A valid EnemyFactory is required.");
        }

        this.entityManager = entityManager;
        this.spatialIndex = spatialIndex;
        this.enemyFactory = enemyFactory;

        this.seed = normalizeSeed(seed);
        this.randomGenerator = new SeededRandom(this.seed);
    }

    /**
     * Advances and returns the next pseudo-random number in [0, 1).
     *
     * @returns {number}
     */
    random() {
        return this.randomGenerator.next();
    }

    /**
     * Shuffles an array using the spawner's seeded PRNG.
     *
     * @param {Array} array - Array to shuffle.
     * @returns {Array}
     */
    shuffle(array) {
        return this.randomGenerator.shuffle(array);
    }

    /**
     * Spawns the requested counts of each enemy archetype across unoccupied
     * `"floor"` tiles within `rooms` at depth `z`.
     *
     * @param {object} options
     * @param {Array<{x: number, y: number, width: number, height: number}>} options.rooms - Candidate dungeon rooms.
     * @param {Record<string, number>} options.counts - Map of archetypeId -> spawn count.
     * @param {number} [options.z=0] - Target dungeon depth level.
     * @returns {Array<object>} Newly spawned enemy entities.
     */
    spawnEnemies({ rooms, counts, z = 0 }) {
        if (!Array.isArray(rooms) || rooms.length === 0) {
            throw new TypeError("At least one room is required.");
        }

        if (!counts || typeof counts !== "object" || Array.isArray(counts)) {
            throw new TypeError("Enemy counts must be an object.");
        }

        if (!Number.isInteger(z) || z < 0) {
            throw new RangeError(
                "Dungeon level must be a non-negative integer.",
            );
        }

        const world = this.spatialIndex.world;

        if (z >= world.depth) {
            throw new RangeError("Dungeon level is outside the world.");
        }

        let totalRequested = 0;

        for (const [archetypeId, count] of Object.entries(counts)) {
            if (!archetypeId.trim()) {
                throw new TypeError("Enemy archetype IDs cannot be empty.");
            }

            if (!Number.isInteger(count) || count < 0) {
                throw new RangeError(
                    `Enemy count for "${archetypeId}" must be a non-negative integer.`,
                );
            }

            if (!this.enemyFactory.archetypeRegistry.get(archetypeId)) {
                throw new Error(`Unknown enemy archetype: ${archetypeId}`);
            }

            totalRequested += count;
        }

        // Collect valid floor positions from the generated rooms, deduplicated by coordinate key.
        const candidatesByPosition = new Map();

        for (const room of rooms) {
            if (
                !room ||
                !Number.isInteger(room.x) ||
                !Number.isInteger(room.y) ||
                !Number.isInteger(room.width) ||
                !Number.isInteger(room.height) ||
                room.width <= 0 ||
                room.height <= 0
            ) {
                throw new TypeError(
                    "Every room must have valid integer dimensions.",
                );
            }

            for (let y = room.y; y < room.y + room.height; y++) {
                for (let x = room.x; x < room.x + room.width; x++) {
                    if (!world.isInBounds(x, y, z)) {
                        continue;
                    }

                    const tile = world.getTile(x, y, z);

                    if (tile.terrainId !== "floor") {
                        continue;
                    }

                    if (this.spatialIndex.getEntitiesAt(x, y, z).length > 0) {
                        continue;
                    }

                    candidatesByPosition.set(`${x},${y},${z}`, { x, y, z });
                }
            }
        }

        const candidates = [...candidatesByPosition.values()];

        if (candidates.length < totalRequested) {
            throw new Error(
                `Not enough available floor tiles: requested ${totalRequested}, found ${candidates.length}.`,
            );
        }

        // Reset the generator so repeated spawning uses identical placements.
        this.randomGenerator = new SeededRandom(this.seed);
        this.shuffle(candidates);

        const spawnedEnemies = [];
        let positionIndex = 0;

        for (const [archetypeId, count] of Object.entries(counts)) {
            for (let i = 0; i < count; i++) {
                const position = candidates[positionIndex++];

                const enemy = this.enemyFactory.createEnemy(
                    archetypeId,
                    position.x,
                    position.y,
                    position.z,
                );

                this.spatialIndex.addEntity(enemy);
                spawnedEnemies.push(enemy);
            }
        }

        return spawnedEnemies;
    }
}
