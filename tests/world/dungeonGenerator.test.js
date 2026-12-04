import test from "node:test";
import assert from "node:assert/strict";

import {
    DungeonGenerator,
    DUNGEON_TERRAIN,
    DUNGEON_GLYPHS,
} from "../../src/world/dungeonGenerator.js";

function makeDungeon(seed = 12345) {
    return new DungeonGenerator({
        width: 50,
        height: 30,
        maxRooms: 8,
        maxAttempts: 300,
        seed,
    }).generate();
}

function getTerrain(world, x, y) {
    return world.getTile(x, y).terrainId;
}

function isWalkableTerrain(terrain) {
    return [
        DUNGEON_TERRAIN.FLOOR,
        DUNGEON_TERRAIN.DOOR,
        DUNGEON_TERRAIN.STAIRS_UP,
        DUNGEON_TERRAIN.STAIRS_DOWN,
    ].includes(terrain);
}

test("generator creates multiple rooms", () => {
    const { rooms } = makeDungeon();

    assert.ok(rooms.length >= 2);
    assert.ok(rooms.length <= 8);
});

test("rooms are carved as ordinary floor", () => {
    const { world, rooms } = makeDungeon();

    for (const room of rooms) {
        const x = Math.floor(room.x + room.width / 2);
        const y = Math.floor(room.y + room.height / 2);

        assert.ok(isWalkableTerrain(getTerrain(world, x, y)));
    }
});

test("corridors use ordinary floor tiles", () => {
    const { world } = makeDungeon();

    for (let y = 0; y < world.height; y++) {
        for (let x = 0; x < world.width; x++) {
            assert.notEqual(getTerrain(world, x, y), "corridor");
        }
    }
});

test("dungeon has distinct doors and stairs", () => {
    const { world, stairs } = makeDungeon();

    let doorCount = 0;

    for (let y = 0; y < world.height; y++) {
        for (let x = 0; x < world.width; x++) {
            if (getTerrain(world, x, y) === DUNGEON_TERRAIN.DOOR) {
                doorCount++;
            }
        }
    }

    assert.ok(doorCount > 0);
    assert.equal(
        getTerrain(world, stairs.up.x, stairs.up.y),
        DUNGEON_TERRAIN.STAIRS_UP,
    );
    assert.equal(
        getTerrain(world, stairs.down.x, stairs.down.y),
        DUNGEON_TERRAIN.STAIRS_DOWN,
    );
});

test("stairs occupy different positions", () => {
    const { stairs } = makeDungeon();

    assert.notDeepEqual(stairs.up, stairs.down);
});

test("all rooms are connected by walkable tiles", () => {
    const { world, rooms, stairs } = makeDungeon();

    const queue = [{ ...stairs.up }];
    const visited = new Set([`${stairs.up.x},${stairs.up.y}`]);

    while (queue.length > 0) {
        const current = queue.shift();

        for (const neighbor of world.getNeighbors(current.x, current.y)) {
            const key = `${neighbor.x},${neighbor.y}`;

            if (visited.has(key)) continue;

            if (!isWalkableTerrain(getTerrain(world, neighbor.x, neighbor.y)))
                continue;

            visited.add(key);
            queue.push(neighbor);
        }
    }

    for (const room of rooms) {
        const x = Math.floor(room.x + room.width / 2);
        const y = Math.floor(room.y + room.height / 2);

        assert.ok(
            visited.has(`${x},${y}`),
            `Room at ${x}, ${y} is disconnected`,
        );
    }

    assert.ok(visited.has(`${stairs.down.x},${stairs.down.y}`));
});

test("same seed produces the same dungeon", () => {
    const first = makeDungeon(9876);
    const second = makeDungeon(9876);

    for (let y = 0; y < first.world.height; y++) {
        for (let x = 0; x < first.world.width; x++) {
            assert.equal(
                getTerrain(first.world, x, y),
                getTerrain(second.world, x, y),
            );
        }
    }
});

test("glyphs distinguish walls, floors, doors, and stairs", () => {
    assert.equal(DUNGEON_GLYPHS.wall, "#");
    assert.equal(DUNGEON_GLYPHS.floor, ".");
    assert.equal(DUNGEON_GLYPHS.door, "+");
    assert.equal(DUNGEON_GLYPHS.stairs_up, "<");
    assert.equal(DUNGEON_GLYPHS.stairs_down, ">");
});
