import { normalizeSeed, deriveSeed } from "./seededRandom.js";

/**
 * Manages persistent dungeon floors across depths, deriving deterministic
 * per-floor seeds and linking consecutive levels via staircase connections.
 */
export class DungeonLevelManager {
    /**
     * @param {object} options
     * @param {number|string} options.worldSeed - Root seed for the entire dungeon run.
     * @param {Function} options.createLevel - Factory callback producing a floor state.
     */
    constructor({ worldSeed, createLevel }) {
        if (typeof createLevel !== "function") {
            throw new TypeError(
                "DungeonLevelManager requires a createLevel function.",
            );
        }

        this.worldSeed = normalizeSeed(worldSeed);
        this.createLevel = createLevel;

        // Floor number -> persistent floor state.
        this.levels = new Map();

        // Upper floor depth -> connection to the floor below.
        this.stairConnections = new Map();

        this.activeDepth = null;
    }

    /** Returns the cached level for `depth`, or null if not yet generated. */
    getLevel(depth) {
        this.validateDepth(depth);
        return this.levels.get(depth) ?? null;
    }

    /** Returns true if floor `depth` has already been generated and cached. */
    hasLevel(depth) {
        this.validateDepth(depth);
        return this.levels.has(depth);
    }

    /**
     * Retrieves floor `depth`, generating and linking any missing intermediate
     * floors in ascending order so stair connections always have an upper partner.
     */
    getOrCreateLevel(depth) {
        this.validateDepth(depth);

        // Generate missing floors in ascending order.
        // This ensures every new floor has an upper floor
        // available for its staircase connection.
        let requestedLevel = null;

        for (let currentDepth = 1; currentDepth <= depth; currentDepth++) {
            const existingLevel = this.levels.get(currentDepth);

            if (existingLevel) {
                requestedLevel = existingLevel;
                continue;
            }

            const seeds = Object.freeze({
                layout: deriveSeed(
                    this.worldSeed,
                    "level",
                    currentDepth,
                    "layout",
                ),

                enemies: deriveSeed(
                    this.worldSeed,
                    "level",
                    currentDepth,
                    "enemies",
                ),

                items: deriveSeed(
                    this.worldSeed,
                    "level",
                    currentDepth,
                    "items",
                ),

                features: deriveSeed(
                    this.worldSeed,
                    "level",
                    currentDepth,
                    "features",
                ),
            });

            const generatedLevel = this.createLevel({
                depth: currentDepth,
                worldSeed: this.worldSeed,
                seeds,
            });

            this.validateGeneratedLevel(generatedLevel);

            const level = {
                ...generatedLevel,
                depth: currentDepth,
                seeds,

                exploredTiles:
                    generatedLevel.exploredTiles instanceof Set
                        ? generatedLevel.exploredTiles
                        : new Set(),

                stairs: {
                    up: generatedLevel.stairs?.up ?? null,
                    down: generatedLevel.stairs?.down ?? null,
                },

                stairLinks: {
                    up: null,
                    down: null,
                },
            };

            // The first floor is the dungeon entrance.
            if (currentDepth === 1) {
                level.stairs.up = null;
            }

            // Connect this floor to the previous one.
            if (currentDepth > 1) {
                const upperLevel = this.levels.get(currentDepth - 1);

                if (!upperLevel) {
                    throw new Error(
                        `Cannot generate floor ${currentDepth}: ` +
                            `floor ${currentDepth - 1} is missing.`,
                    );
                }

                this.connectLevels(upperLevel, level);
            }

            // Cache only after successful generation and connection.
            this.levels.set(currentDepth, level);
            requestedLevel = level;
        }

        return requestedLevel;
    }

    /**
     * Links the downward stairs of `upperLevel` to the upward stairs of `lowerLevel`.
     */
    connectLevels(upperLevel, lowerLevel) {
        const upperDepth = upperLevel.depth;
        const lowerDepth = lowerLevel.depth;

        if (lowerDepth !== upperDepth + 1) {
            throw new Error(
                "Stair connections must link consecutive dungeon floors.",
            );
        }

        if (!upperLevel.stairs.down || !lowerLevel.stairs.up) {
            throw new Error(
                `Cannot connect floors ${upperDepth} and ${lowerDepth}: ` +
                    "a staircase is missing.",
            );
        }

        const connection = Object.freeze({
            id: `stairs-${upperDepth}-${lowerDepth}`,
            upperDepth,
            lowerDepth,
            upperPosition: { ...upperLevel.stairs.down },
            lowerPosition: { ...lowerLevel.stairs.up },
        });

        this.stairConnections.set(upperDepth, connection);

        upperLevel.stairLinks.down = connection;
        lowerLevel.stairLinks.up = connection;
    }

    /** Returns the stair connection metadata in `direction` ("up" | "down") for `depth`. */
    getStairConnection(depth, direction) {
        this.validateDepth(depth);

        if (direction !== "up" && direction !== "down") {
            throw new RangeError(
                'Stair direction must be either "up" or "down".',
            );
        }

        const level = this.getLevel(depth);

        if (!level) {
            return null;
        }

        return level.stairLinks[direction];
    }

    /**
     * Resolves the target floor depth and arrival tile coordinates for traveling
     * along stairs in `direction` from `depth`, or null if unlinked.
     */
    getStairDestination(depth, direction) {
        const connection = this.getStairConnection(depth, direction);

        if (!connection) {
            return null;
        }

        if (direction === "down") {
            return {
                depth: connection.lowerDepth,
                position: { ...connection.lowerPosition },
            };
        }

        return {
            depth: connection.upperDepth,
            position: { ...connection.upperPosition },
        };
    }

    /** Ensures floor `depth` exists, marks it as the active floor, and returns it. */
    activateLevel(depth) {
        const level = this.getOrCreateLevel(depth);

        this.activeDepth = depth;

        return level;
    }

    /** Returns the currently active floor state, or null if none is active. */
    getActiveLevel() {
        if (this.activeDepth === null) {
            return null;
        }

        return this.levels.get(this.activeDepth) ?? null;
    }

    /** Returns all generated floor depths sorted in ascending order. */
    getVisitedDepths() {
        return [...this.levels.keys()].sort((a, b) => a - b);
    }

    /** Returns the number of floors generated and cached so far. */
    getVisitedLevelCount() {
        return this.levels.size;
    }

    /** Ensures `depth` is a positive integer (>= 1). */
    validateDepth(depth) {
        if (!Number.isInteger(depth) || depth < 1) {
            throw new RangeError("Dungeon depth must be a positive integer.");
        }
    }

    /** Verifies that a factory-created level includes a valid `GridWorld` and matching `SpatialIndex`. */
    validateGeneratedLevel(level) {
        if (!level || typeof level !== "object") {
            throw new TypeError("Level factory must return a level object.");
        }

        if (
            !level.world ||
            typeof level.world.getTile !== "function" ||
            typeof level.world.isInBounds !== "function"
        ) {
            throw new TypeError(
                "Generated level must contain a valid GridWorld.",
            );
        }

        if (
            !level.spatialIndex ||
            level.spatialIndex.world !== level.world ||
            typeof level.spatialIndex.addEntity !== "function" ||
            typeof level.spatialIndex.removeEntity !== "function"
        ) {
            throw new TypeError(
                "Generated level must contain a SpatialIndex " +
                    "belonging to its GridWorld.",
            );
        }
    }
}
