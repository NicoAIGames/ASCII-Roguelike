import test from "node:test";
import assert from "node:assert/strict";

import {
    DungeonGenerator,
    DUNGEON_TERRAIN,
} from "../../src/world/dungeonGenerator.js";

function generate(seed) {
    return new DungeonGenerator({
        width: 70,
        height: 40,
        maxRooms: 12,
        seed,
    }).generate();
}

test("rooms have valid geometric shapes", () => {
    const { rooms } = generate(12345);

    const validShapes = ["rectangle", "rounded", "oval", "cross", "irregular"];

    for (const room of rooms) {
        assert.ok(validShapes.includes(room.shape));
        assert.ok(room.floorTiles.length > 0);
        assert.ok(
            room.floorTileKeys.has(
                `${Math.floor(room.x + room.width / 2)},${Math.floor(room.y + room.height / 2)}`,
            ),
        );
    }
});

test("room floor tiles remain inside their bounds", () => {
    const { rooms } = generate(54321);

    for (const room of rooms) {
        for (const tile of room.floorTiles) {
            assert.ok(tile.x >= room.x);
            assert.ok(tile.x < room.x + room.width);
            assert.ok(tile.y >= room.y);
            assert.ok(tile.y < room.y + room.height);
        }
    }
});

test("irregular rooms are connected", () => {
    const { rooms } = generate(98765);

    for (const room of rooms.filter((room) => room.shape === "irregular")) {
        const visited = new Set();
        const queue = [room.floorTiles[0]];

        visited.add(`${queue[0].x},${queue[0].y}`);

        for (let i = 0; i < queue.length; i++) {
            const tile = queue[i];

            const neighbors = [
                [tile.x + 1, tile.y],
                [tile.x - 1, tile.y],
                [tile.x, tile.y + 1],
                [tile.x, tile.y - 1],
            ];

            for (const [x, y] of neighbors) {
                const key = `${x},${y}`;

                if (room.floorTileKeys.has(key) && !visited.has(key)) {
                    visited.add(key);
                    queue.push({ x, y });
                }
            }
        }

        assert.equal(
            visited.size,
            room.floorTiles.length,
            "Irregular room contains disconnected floor tiles.",
        );
    }
});

test("room generation is deterministic", () => {
    const first = generate(123456);
    const second = generate(123456);

    assert.deepEqual(first.rooms, second.rooms);
    assert.deepEqual(first.connections, second.connections);
});

test("all room floor tiles are carved into the world", () => {
    const { world, rooms } = generate(24680);

    for (const room of rooms) {
        for (const tile of room.floorTiles) {
            const terrain = world.getTile(tile.x, tile.y).terrainId;

            assert.ok(
                terrain === DUNGEON_TERRAIN.FLOOR ||
                    terrain === DUNGEON_TERRAIN.DOOR ||
                    terrain === DUNGEON_TERRAIN.STAIRS_UP ||
                    terrain === DUNGEON_TERRAIN.STAIRS_DOWN,
                `Room tile (${tile.x}, ${tile.y}) was not carved into the world. Got: ${terrain}`,
            );
        }
    }
});

test("all room centers are reachable through corridors and doors", () => {
    const { world, rooms } = generate(24681);

    const width = 70;
    const height = 40;

    const walkableTerrain = new Set([
        DUNGEON_TERRAIN.FLOOR,
        DUNGEON_TERRAIN.DOOR,
        DUNGEON_TERRAIN.OPEN_DOOR,
        DUNGEON_TERRAIN.STAIRS_UP,
        DUNGEON_TERRAIN.STAIRS_DOWN,
    ]);

    const start = {
        x: Math.floor(rooms[0].x + rooms[0].width / 2),
        y: Math.floor(rooms[0].y + rooms[0].height / 2),
    };

    const visited = new Set([`${start.x},${start.y}`]);

    const queue = [start];

    for (let i = 0; i < queue.length; i++) {
        const current = queue[i];

        const neighbors = [
            { x: current.x + 1, y: current.y },
            { x: current.x - 1, y: current.y },
            { x: current.x, y: current.y + 1 },
            { x: current.x, y: current.y - 1 },
        ];

        for (const neighbor of neighbors) {
            if (
                neighbor.x < 0 ||
                neighbor.x >= width ||
                neighbor.y < 0 ||
                neighbor.y >= height
            ) {
                continue;
            }

            const key = `${neighbor.x},${neighbor.y}`;

            if (visited.has(key)) continue;

            const terrain = world.getTile(neighbor.x, neighbor.y).terrainId;

            if (!walkableTerrain.has(terrain)) continue;

            visited.add(key);
            queue.push(neighbor);
        }
    }

    for (const room of rooms) {
        const centerX = Math.floor(room.x + room.width / 2);

        const centerY = Math.floor(room.y + room.height / 2);

        assert.ok(
            visited.has(`${centerX},${centerY}`),
            `Room ${room.id} is disconnected from the dungeon.`,
        );
    }
});

test("doors are placed between opposite walls in corridors", () => {
    const { world, rooms } = generate(13579);

    const width = 70;
    const height = 40;
    let doorCount = 0;

    const walkable = new Set([
        DUNGEON_TERRAIN.FLOOR,
        DUNGEON_TERRAIN.DOOR,
        DUNGEON_TERRAIN.OPEN_DOOR,
        DUNGEON_TERRAIN.STAIRS_UP,
        DUNGEON_TERRAIN.STAIRS_DOWN,
    ]);

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            if (world.getTile(x, y).terrainId !== DUNGEON_TERRAIN.DOOR) {
                continue;
            }

            doorCount++;

            const key = `${x},${y}`;

            console.log(`\nDoor at (${x}, ${y})`);

            for (let dy = -1; dy <= 1; dy++) {
                let row = "";

                for (let dx = -1; dx <= 1; dx++) {
                    const terrain = world.getTile(x + dx, y + dy).terrainId;

                    const glyph = {
                        wall: "#",
                        floor: ".",
                        door: "+",
                        open_door: "'",
                        stairs_up: "<",
                        stairs_down: ">",
                    };

                    row += glyph[terrain] ?? "?";
                }

                console.log(row);
            }

            assert.ok(
                rooms.every((room) => !room.floorTileKeys.has(key)),
                `Door at (${x}, ${y}) is inside a room.`,
            );

            const north = world.getTile(x, y - 1).terrainId;
            const south = world.getTile(x, y + 1).terrainId;
            const east = world.getTile(x + 1, y).terrainId;
            const west = world.getTile(x - 1, y).terrainId;

            const horizontalDoorway =
                north === DUNGEON_TERRAIN.WALL &&
                south === DUNGEON_TERRAIN.WALL &&
                walkable.has(east) &&
                walkable.has(west);

            const verticalDoorway =
                east === DUNGEON_TERRAIN.WALL &&
                west === DUNGEON_TERRAIN.WALL &&
                walkable.has(north) &&
                walkable.has(south);

            assert.ok(
                horizontalDoorway || verticalDoorway,
                `Door at (${x}, ${y}) is not framed by two opposite walls.`,
            );
        }
    }

    assert.ok(doorCount > 0, "Expected at least one valid door.");
});
