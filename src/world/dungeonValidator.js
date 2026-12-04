import { DUNGEON_TERRAIN } from "./dungeonGenerator.js";

const WALKABLE_TERRAINS = new Set([
    DUNGEON_TERRAIN.FLOOR,
    DUNGEON_TERRAIN.DOOR,
    DUNGEON_TERRAIN.OPEN_DOOR,
    DUNGEON_TERRAIN.STAIRS_UP,
    DUNGEON_TERRAIN.STAIRS_DOWN,
]);

/**
 * Validates generated dungeon floors for structural integrity: full room
 * connectivity, stair placement/terrain alignment, and valid door framing.
 */
export class DungeonValidator {
    /**
     * Runs all structural checks on a generated floor and returns `{ valid, errors }`.
     */
    validate({ world, rooms, stairs, depth } = {}) {
        const errors = [];

        if (
            !world ||
            !Number.isInteger(world.width) ||
            !Number.isInteger(world.height) ||
            !Array.isArray(rooms) ||
            rooms.length === 0 ||
            typeof world.getTile !== "function"
        ) {
            return {
                valid: false,
                errors: ["Dungeon has no valid world or rooms."],
            };
        }

        const inBounds = (x, y) =>
            Number.isInteger(x) &&
            Number.isInteger(y) &&
            x >= 0 &&
            x < world.width &&
            y >= 0 &&
            y < world.height;

        const getTerrain = (x, y) => {
            if (!inBounds(x, y)) {
                return null;
            }

            return typeof world.getTerrain === "function"
                ? world.getTerrain(x, y)
                : (world.getTile(x, y)?.terrainId ?? null);
        };

        const isWalkable = (x, y) => WALKABLE_TERRAINS.has(getTerrain(x, y));

        // --------------------------------------------------
        // ROOM CONNECTIVITY
        // --------------------------------------------------

        const floodFill = (start) => {
            const visited = new Set();
            const queue = [];

            if (!start || !isWalkable(start.x, start.y)) {
                return visited;
            }

            const add = (x, y) => {
                const key = `${x},${y}`;

                if (visited.has(key) || !isWalkable(x, y)) {
                    return;
                }

                visited.add(key);
                queue.push({ x, y });
            };

            add(start.x, start.y);

            for (let i = 0; i < queue.length; i++) {
                const current = queue[i];

                add(current.x + 1, current.y);
                add(current.x - 1, current.y);
                add(current.x, current.y + 1);
                add(current.x, current.y - 1);
            }

            return visited;
        };

        const startRoom = rooms[0];

        const start = {
            x: Math.floor(startRoom.x + startRoom.width / 2),
            y: Math.floor(startRoom.y + startRoom.height / 2),
        };

        const reachable = floodFill(start);

        for (const room of rooms) {
            for (const tile of room.floorTiles) {
                if (!reachable.has(`${tile.x},${tile.y}`)) {
                    errors.push(
                        `Room ${room.id} contains an unreachable tile at (${tile.x}, ${tile.y}).`,
                    );
                    break;
                }
            }
        }

        // --------------------------------------------------
        // STAIR VALIDATION
        // --------------------------------------------------

        if (depth !== undefined) {
            if (!Number.isInteger(depth) || depth < 1) {
                errors.push(`Invalid dungeon depth: ${depth}.`);
            } else {
                if (depth === 1 && stairs?.up) {
                    errors.push(
                        "The entrance floor must not have upward stairs.",
                    );
                }

                if (depth > 1 && !stairs?.up) {
                    errors.push(
                        `Floor ${depth} is missing its upward staircase.`,
                    );
                }

                if (!stairs?.down) {
                    errors.push(
                        `Floor ${depth} is missing its downward staircase.`,
                    );
                }
            }
        }

        const expectedStairTerrains = {
            up: DUNGEON_TERRAIN.STAIRS_UP,
            down: DUNGEON_TERRAIN.STAIRS_DOWN,
        };

        if (stairs) {
            for (const [direction, position] of Object.entries(stairs)) {
                if (!position) {
                    continue;
                }

                if (!inBounds(position.x, position.y)) {
                    errors.push(
                        `${direction} stairs have an invalid position.`,
                    );
                    continue;
                }

                const key = `${position.x},${position.y}`;

                if (!reachable.has(key)) {
                    errors.push(
                        `${direction} stairs at (${position.x}, ${position.y}) are unreachable.`,
                    );
                }

                const expectedTerrain = expectedStairTerrains[direction];

                if (
                    expectedTerrain &&
                    getTerrain(position.x, position.y) !== expectedTerrain
                ) {
                    errors.push(
                        `${direction} stairs metadata does not match the terrain at (${position.x}, ${position.y}).`,
                    );
                }
            }
        }

        // --------------------------------------------------
        // DOOR VALIDATION
        // --------------------------------------------------

        for (let y = 0; y < world.height; y++) {
            for (let x = 0; x < world.width; x++) {
                if (getTerrain(x, y) !== DUNGEON_TERRAIN.DOOR) {
                    continue;
                }

                const key = `${x},${y}`;

                const insideRoom = rooms.some((room) =>
                    room.floorTileKeys.has(key),
                );

                if (insideRoom) {
                    errors.push(`Door at (${x}, ${y}) is inside a room.`);
                }

                const north = getTerrain(x, y - 1);
                const south = getTerrain(x, y + 1);
                const east = getTerrain(x + 1, y);
                const west = getTerrain(x - 1, y);

                const horizontalDoor =
                    north === DUNGEON_TERRAIN.WALL &&
                    south === DUNGEON_TERRAIN.WALL &&
                    isWalkable(x - 1, y) &&
                    isWalkable(x + 1, y);

                const verticalDoor =
                    east === DUNGEON_TERRAIN.WALL &&
                    west === DUNGEON_TERRAIN.WALL &&
                    isWalkable(x, y - 1) &&
                    isWalkable(x, y + 1);

                if (!horizontalDoor && !verticalDoor) {
                    errors.push(
                        `Door at (${x}, ${y}) is not framed by two opposite walls with walkable approaches.`,
                    );
                }

                if (!reachable.has(key)) {
                    errors.push(`Door at (${x}, ${y}) is unreachable.`);
                }
            }
        }

        return {
            valid: errors.length === 0,
            errors,
        };
    }
}
