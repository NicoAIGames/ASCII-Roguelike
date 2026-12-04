import { DUNGEON_TERRAIN } from "./dungeonConstants.js";

export function roomCenter(room) {
    return {
        x: Math.floor(room.x + room.width / 2),
        y: Math.floor(room.y + room.height / 2),
    };
}

export function isInsideRoom(position, room) {
    return room.floorTileKeys.has(`${position.x},${position.y}`);
}

export function isAdjacentToRoomBoundary(position, room) {
    const neighbors = [
        { x: position.x + 1, y: position.y },
        { x: position.x - 1, y: position.y },
        { x: position.x, y: position.y + 1 },
        { x: position.x, y: position.y - 1 },
    ];

    return neighbors.some((neighbor) => !isInsideRoom(neighbor, room));
}

export function isRoomBoundaryTile(position, room) {
    if (!isInsideRoom(position, room)) {
        return false;
    }

    return isAdjacentToRoomBoundary(position, room);
}

export function chooseCorridorStyle(randomInt) {
    const roll = randomInt(0, 99);

    if (roll < 35) return "l-shaped";
    if (roll < 60) return "bent";
    if (roll < 80) return "winding";

    return "wide";
}

export function createOrthogonalPath(start, end, horizontalFirst) {
    const path = [{ ...start }];

    let x = start.x;
    let y = start.y;

    const moveHorizontally = (targetX) => {
        while (x !== targetX) {
            x += Math.sign(targetX - x);
            path.push({ x, y });
        }
    };

    const moveVertically = (targetY) => {
        while (y !== targetY) {
            y += Math.sign(targetY - y);
            path.push({ x, y });
        }
    };

    if (horizontalFirst) {
        moveHorizontally(end.x);
        moveVertically(end.y);
    } else {
        moveVertically(end.y);
        moveHorizontally(end.x);
    }

    return path;
}

export function joinPaths(waypoints, random) {
    const path = [];

    for (let i = 0; i < waypoints.length - 1; i++) {
        const start = waypoints[i];
        const end = waypoints[i + 1];

        const segment = createOrthogonalPath(start, end, random() < 0.5);

        // Avoid duplicating the connecting waypoint.
        if (i > 0) {
            segment.shift();
        }

        path.push(...segment);
    }

    return path;
}

export function createCorridorPath(
    firstRoom,
    secondRoom,
    style = "l-shaped",
    { random, randomInt },
) {
    const start = roomCenter(firstRoom);
    const end = roomCenter(secondRoom);

    if (style === "l-shaped" || style === "wide") {
        const horizontalFirst = random() < 0.5;
        return createOrthogonalPath(start, end, horizontalFirst);
    }

    if (style === "bent") {
        const waypoint = {
            x: randomInt(Math.min(start.x, end.x), Math.max(start.x, end.x)),
            y: randomInt(Math.min(start.y, end.y), Math.max(start.y, end.y)),
        };

        return joinPaths([start, waypoint, end], random);
    }

    if (style === "winding") {
        const firstWaypoint = {
            x: Math.round(start.x + (end.x - start.x) / 3),
            y: randomInt(Math.min(start.y, end.y), Math.max(start.y, end.y)),
        };

        const secondWaypoint = {
            x: Math.round(start.x + (2 * (end.x - start.x)) / 3),
            y: randomInt(Math.min(start.y, end.y), Math.max(start.y, end.y)),
        };

        return joinPaths([start, firstWaypoint, secondWaypoint, end], random);
    }

    throw new RangeError(`Unknown corridor style: ${style}`);
}

export function getCorridorSidePosition(path, index) {
    const position = path[index];

    const previous = path[Math.max(0, index - 1)];
    const next = path[Math.min(path.length - 1, index + 1)];

    const dx = next.x - previous.x;
    const dy = next.y - previous.y;

    if (Math.abs(dx) >= Math.abs(dy)) {
        return {
            x: position.x,
            y: position.y + 1,
        };
    }

    return {
        x: position.x + 1,
        y: position.y,
    };
}

export function isAdjacentToRoom(position, room) {
    const neighbors = [
        { x: position.x + 1, y: position.y },
        { x: position.x - 1, y: position.y },
        { x: position.x, y: position.y + 1 },
        { x: position.x, y: position.y - 1 },
    ];

    return neighbors.some((neighbor) => isInsideRoom(neighbor, room));
}

export function findRoomExitIndex(path, room, fromEnd = false) {
    const start = fromEnd ? path.length - 1 : 0;
    const direction = fromEnd ? -1 : 1;

    for (let i = start; i >= 0 && i < path.length; i += direction) {
        if (!isInsideRoom(path[i], room)) {
            return i;
        }
    }

    return -1;
}

export function carveCorridor({
    world,
    path,
    width = 1,
    rooms = [],
    endpointRooms = [],
    boundsWidth,
    boundsHeight,
}) {
    const entranceIndices = new Map();

    if (endpointRooms.length >= 2) {
        entranceIndices.set(
            endpointRooms[0],
            findRoomExitIndex(path, endpointRooms[0], false),
        );

        entranceIndices.set(
            endpointRooms[1],
            findRoomExitIndex(path, endpointRooms[1], true),
        );
    }

    for (let i = 0; i < path.length; i++) {
        const position = path[i];

        world.setTerrain(position.x, position.y, DUNGEON_TERRAIN.FLOOR);

        if (width <= 1 || path.length <= 1) {
            continue;
        }

        const extraPosition = getCorridorSidePosition(path, i);

        if (
            extraPosition.x <= 0 ||
            extraPosition.x >= boundsWidth - 1 ||
            extraPosition.y <= 0 ||
            extraPosition.y >= boundsHeight - 1
        ) {
            continue;
        }

        if (rooms.some((room) => isInsideRoom(extraPosition, room))) {
            continue;
        }

        const adjacentRooms = rooms.filter((room) =>
            isAdjacentToRoom(extraPosition, room),
        );

        if (adjacentRooms.length > 0) {
            const allowedEntranceWidening =
                endpointRooms.some(
                    (room) =>
                        entranceIndices.get(room) === i &&
                        adjacentRooms.includes(room),
                ) &&
                adjacentRooms.every((room) => endpointRooms.includes(room));

            if (!allowedEntranceWidening) {
                continue;
            }
        }

        world.setTerrain(
            extraPosition.x,
            extraPosition.y,
            DUNGEON_TERRAIN.FLOOR,
        );
    }
}

export function isWalkableDoorApproach(world, position) {
    const terrain =
        typeof world.getTerrain === "function"
            ? world.getTerrain(position.x, position.y)
            : world.getTile(position.x, position.y)?.terrainId;

    return (
        terrain === DUNGEON_TERRAIN.FLOOR ||
        terrain === DUNGEON_TERRAIN.DOOR ||
        terrain === DUNGEON_TERRAIN.OPEN_DOOR ||
        terrain === DUNGEON_TERRAIN.STAIRS_UP ||
        terrain === DUNGEON_TERRAIN.STAIRS_DOWN
    );
}

export function isValidDoorPosition(world, path, index, rooms) {
    const position = path[index];

    if (rooms.some((room) => isInsideRoom(position, room))) {
        return false;
    }

    const previous = path[index - 1];
    const next = path[index + 1];

    if (!previous || !next) {
        return false;
    }

    const dx = position.x - previous.x;
    const dy = position.y - previous.y;

    let wallA;
    let wallB;
    let approachA;
    let approachB;

    if (dx !== 0) {
        wallA = { x: position.x, y: position.y - 1 };
        wallB = { x: position.x, y: position.y + 1 };
        approachA = { x: position.x - 1, y: position.y };
        approachB = { x: position.x + 1, y: position.y };
    } else if (dy !== 0) {
        wallA = { x: position.x - 1, y: position.y };
        wallB = { x: position.x + 1, y: position.y };
        approachA = { x: position.x, y: position.y - 1 };
        approachB = { x: position.x, y: position.y + 1 };
    } else {
        return false;
    }

    const getTerrainAt = (pos) =>
        typeof world.getTerrain === "function"
            ? world.getTerrain(pos.x, pos.y)
            : world.getTile(pos.x, pos.y)?.terrainId;

    const terrainA = getTerrainAt(wallA);
    const terrainB = getTerrainAt(wallB);

    if (
        terrainA !== DUNGEON_TERRAIN.WALL ||
        terrainB !== DUNGEON_TERRAIN.WALL
    ) {
        return false;
    }

    return (
        isWalkableDoorApproach(world, approachA) &&
        isWalkableDoorApproach(world, approachB)
    );
}

export function findRoomEntrance(path, room, fromEnd, world, rooms = []) {
    const start = fromEnd ? path.length - 1 : 0;
    const direction = fromEnd ? -1 : 1;

    for (let i = start; i >= 0 && i < path.length; i += direction) {
        const position = path[i];

        if (isInsideRoom(position, room)) {
            continue;
        }

        if (isValidDoorPosition(world, path, i, rooms)) {
            return [{ ...position }];
        }

        return null;
    }

    return null;
}
