import { SeededRandom, normalizeSeed } from "./seededRandom.js";
import { GridWorld } from "./gridWorld.js";

export const DUNGEON_TERRAIN = Object.freeze({
    WALL: "wall",
    FLOOR: "floor",
    DOOR: "door",
    OPEN_DOOR: "open_door",
    STAIRS_UP: "stairs_up",
    STAIRS_DOWN: "stairs_down",
});

export const DUNGEON_GLYPHS = Object.freeze({
    wall: "#",
    floor: ".",
    door: "+",
    open_door: "'",
    stairs_up: "<",
    stairs_down: ">",
});

export class DungeonGenerator {
    constructor({
        width = 50,
        height = 30,
        minRoomWidth = 5,
        maxRoomWidth = 10,
        minRoomHeight = 4,
        maxRoomHeight = 8,
        maxRooms = 8,
        maxAttempts = 200,
        extraConnectionChance = 0.22,
        seed = 1,
    } = {}) {
        this.width = width;
        this.height = height;
        this.minRoomWidth = minRoomWidth;
        this.maxRoomWidth = maxRoomWidth;
        this.minRoomHeight = minRoomHeight;
        this.maxRoomHeight = maxRoomHeight;
        this.maxRooms = maxRooms;
        this.maxAttempts = maxAttempts;
        this.extraConnectionChance = extraConnectionChance;

        for (const [name, value] of Object.entries({
            width,
            height,
            minRoomWidth,
            maxRoomWidth,
            minRoomHeight,
            maxRoomHeight,
            maxRooms,
            maxAttempts,
        })) {
            if (!Number.isInteger(value) || value <= 0) {
                throw new RangeError(`${name} must be a positive integer.`);
            }
        }

        if (minRoomWidth > maxRoomWidth || minRoomHeight > maxRoomHeight) {
            throw new RangeError(
                "Minimum room dimensions cannot exceed maximum dimensions.",
            );
        }

        if (maxRoomWidth > width - 2 || maxRoomHeight > height - 2) {
            throw new RangeError(
                "Maximum room dimensions are too large for the dungeon.",
            );
        }

        if (
            typeof extraConnectionChance !== "number" ||
            extraConnectionChance < 0 ||
            extraConnectionChance > 1
        ) {
            throw new RangeError(
                "extraConnectionChance must be between 0 and 1.",
            );
        }

        this.seed = normalizeSeed(seed);
        this.randomGenerator = new SeededRandom(this.seed);

        this.columns = Math.ceil(Math.sqrt((maxRooms * width) / height));

        this.rows = Math.ceil(maxRooms / this.columns);

        this.sectionWidth = Math.floor((width - 2) / this.columns);

        this.sectionHeight = Math.floor((height - 2) / this.rows);

        if (
            this.sectionWidth < minRoomWidth + 2 ||
            this.sectionHeight < minRoomHeight + 2 ||
            this.sectionWidth < 3 ||
            this.sectionHeight < 3
        ) {
            throw new RangeError(
                "Dungeon dimensions are too small for the configured room sizes and room count.",
            );
        }
    }

    random() {
        return this.randomGenerator.next();
    }

    randomInt(min, max) {
        return this.randomGenerator.nextInt(min, max);
    }

    generate() {
        // Reset the RNG so repeated calls with this seed are identical.
        this.randomGenerator = new SeededRandom(this.seed);

        const world = new GridWorld(
            this.width,
            this.height,
            1,
            DUNGEON_TERRAIN.WALL,
        );

        const sections = this.selectConnectedSections();
        const rooms = this.generateRooms(sections);

        if (rooms.length === 0) {
            throw new Error("Dungeon generation could not create any rooms.");
        }

        for (const room of rooms) {
            this.carveRoom(world, room);
        }

        const connections = this.generateConnections(rooms);

        // Store entrance candidates until every corridor has been carved.
        const entranceRequests = [];

        for (const connection of connections) {
            const first = rooms[connection.from];
            const second = rooms[connection.to];

            const style = this.chooseCorridorStyle();
            const corridorWidth = style === "wide" ? 2 : 1;

            const path = this.createCorridorPath(first, second, style);

            this.carveCorridor(world, path, corridorWidth, rooms, [
                first,
                second,
            ]);

            entranceRequests.push({
                path,
                room: first,
                fromEnd: false,
            });

            entranceRequests.push({
                path,
                room: second,
                fromEnd: true,
            });
        }

        // Validate entrances against the final corridor layout.
        // Later corridors can no longer invalidate an approved doorway.
        const doors = [];

        for (const request of entranceRequests) {
            const entrance = this.findRoomEntrance(
                request.path,
                request.room,
                request.fromEnd,
                world,
                rooms,
            );

            if (entrance) {
                doors.push(...entrance);
            }
        }

        // Deduplicate door positions before placing them.
        const uniqueDoors = new Map();

        for (const door of doors) {
            uniqueDoors.set(`${door.x},${door.y}`, door);
        }

        for (const door of uniqueDoors.values()) {
            world.setTerrain(door.x, door.y, DUNGEON_TERRAIN.DOOR);
        }

        const stairs = this.placeStairs(world, rooms, connections);

        return {
            world,
            rooms,
            stairs,
            connections,
            sections,
        };
    }

    // --------------------------------------------------
    // MACRO GENERATION
    // --------------------------------------------------

    createSections() {
        const sections = [];

        for (let row = 0; row < this.rows; row++) {
            for (let column = 0; column < this.columns; column++) {
                sections.push({
                    id: sections.length,
                    column,
                    row,
                    x: 1 + column * this.sectionWidth,
                    y: 1 + row * this.sectionHeight,
                    width: this.sectionWidth,
                    height: this.sectionHeight,
                });
            }
        }

        return sections;
    }

    getSectionNeighbors(section, sections) {
        const neighbors = [];

        for (const candidate of sections) {
            const dx = Math.abs(candidate.column - section.column);

            const dy = Math.abs(candidate.row - section.row);

            if (dx + dy === 1) {
                neighbors.push(candidate);
            }
        }

        return neighbors;
    }

    selectConnectedSections() {
        const allSections = this.createSections();

        const start = allSections[this.randomInt(0, allSections.length - 1)];

        const selected = [start];
        const selectedIds = new Set([start.id]);
        const frontier = [];
        const frontierIds = new Set();

        const addNeighbors = (section) => {
            for (const neighbor of this.getSectionNeighbors(
                section,
                allSections,
            )) {
                if (
                    selectedIds.has(neighbor.id) ||
                    frontierIds.has(neighbor.id)
                ) {
                    continue;
                }

                frontier.push(neighbor);
                frontierIds.add(neighbor.id);
            }
        };

        addNeighbors(start);

        while (selected.length < this.maxRooms && frontier.length > 0) {
            const index = this.randomInt(0, frontier.length - 1);

            const section = frontier.splice(index, 1)[0];
            frontierIds.delete(section.id);

            selected.push(section);
            selectedIds.add(section.id);

            addNeighbors(section);
        }

        return selected;
    }

    // --------------------------------------------------
    // ROOM GENERATION
    // --------------------------------------------------

    generateRooms(sections = this.selectConnectedSections()) {
        const rooms = [];

        for (const section of sections) {
            const maxWidth = Math.min(this.maxRoomWidth, section.width - 2);

            const maxHeight = Math.min(this.maxRoomHeight, section.height - 2);

            const width = this.randomInt(this.minRoomWidth, maxWidth);

            const height = this.randomInt(this.minRoomHeight, maxHeight);

            const room = {
                id: rooms.length,
                sectionId: section.id,
                column: section.column,
                row: section.row,
                x: this.randomInt(
                    section.x + 1,
                    section.x + section.width - width - 1,
                ),
                y: this.randomInt(
                    section.y + 1,
                    section.y + section.height - height - 1,
                ),
                width,
                height,
                shape: this.chooseRoomShape(),
            };

            room.floorTiles = this.createRoomFloorTiles(room);
            room.floorTileKeys = new Set(
                room.floorTiles.map((tile) => `${tile.x},${tile.y}`),
            );

            rooms.push(room);
        }

        return rooms;
    }

    chooseRoomShape() {
        const roll = this.randomInt(0, 99);

        if (roll < 25) return "rectangle";
        if (roll < 45) return "rounded";
        if (roll < 60) return "oval";
        if (roll < 75) return "cross";

        return "irregular";
    }

    createRoomFloorTiles(room) {
        const tiles = [];
        const centerX = Math.floor(room.width / 2);
        const centerY = Math.floor(room.height / 2);

        const addTile = (x, y) => {
            if (x < 0 || x >= room.width || y < 0 || y >= room.height) {
                return;
            }

            tiles.push({
                x: room.x + x,
                y: room.y + y,
            });
        };

        if (room.shape === "rectangle") {
            for (let y = 0; y < room.height; y++) {
                for (let x = 0; x < room.width; x++) {
                    addTile(x, y);
                }
            }
        } else if (room.shape === "rounded") {
            for (let y = 0; y < room.height; y++) {
                for (let x = 0; x < room.width; x++) {
                    const isCorner =
                        (x === 0 || x === room.width - 1) &&
                        (y === 0 || y === room.height - 1);

                    if (!isCorner) {
                        addTile(x, y);
                    }
                }
            }
        } else if (room.shape === "oval") {
            const radiusX = Math.max(1, room.width / 2);
            const radiusY = Math.max(1, room.height / 2);

            for (let y = 0; y < room.height; y++) {
                for (let x = 0; x < room.width; x++) {
                    const dx = (x - centerX) / radiusX;
                    const dy = (y - centerY) / radiusY;

                    if (dx * dx + dy * dy <= 1.05) {
                        addTile(x, y);
                    }
                }
            }
        } else if (room.shape === "cross") {
            const horizontalThickness = Math.max(
                2,
                Math.floor(room.height * 0.45),
            );

            const verticalThickness = Math.max(
                2,
                Math.floor(room.width * 0.45),
            );

            for (let y = 0; y < room.height; y++) {
                for (let x = 0; x < room.width; x++) {
                    const horizontal =
                        Math.abs(y - centerY) <= horizontalThickness / 2;

                    const vertical =
                        Math.abs(x - centerX) <= verticalThickness / 2;

                    if (horizontal || vertical) {
                        addTile(x, y);
                    }
                }
            }
        } else if (room.shape === "irregular") {
            this.createIrregularRoomTiles(room, addTile, centerX, centerY);
        }

        return tiles;
    }

    createIrregularRoomTiles(room, addTile, centerX, centerY) {
        // Grow a connected organic shape from the room center.
        const targetSize = Math.max(
            1,
            Math.floor(room.width * room.height * (0.6 + this.random() * 0.2)),
        );

        const selected = new Set();
        const frontier = [];
        const frontierKeys = new Set();

        const addFrontier = (x, y) => {
            const key = `${x},${y}`;

            if (
                x < 0 ||
                x >= room.width ||
                y < 0 ||
                y >= room.height ||
                selected.has(key) ||
                frontierKeys.has(key)
            ) {
                return;
            }

            frontier.push({ x, y });
            frontierKeys.add(key);
        };

        const addSelected = (x, y) => {
            const key = `${x},${y}`;

            if (selected.has(key)) return;

            selected.add(key);
            addTile(x, y);

            addFrontier(x + 1, y);
            addFrontier(x - 1, y);
            addFrontier(x, y + 1);
            addFrontier(x, y - 1);
        };

        addSelected(centerX, centerY);

        while (selected.size < targetSize && frontier.length > 0) {
            const index = this.randomInt(0, frontier.length - 1);

            const next = frontier.splice(index, 1)[0];
            frontierKeys.delete(`${next.x},${next.y}`);

            addSelected(next.x, next.y);
        }
    }

    carveRoom(world, room) {
        for (const tile of room.floorTiles) {
            world.setTerrain(tile.x, tile.y, DUNGEON_TERRAIN.FLOOR);
        }
    }

    center(room) {
        return {
            x: Math.floor(room.x + room.width / 2),
            y: Math.floor(room.y + room.height / 2),
        };
    }

    isInsideRoom(position, room) {
        return room.floorTileKeys.has(`${position.x},${position.y}`);
    }

    // --------------------------------------------------
    // CONNECTION GENERATION
    // --------------------------------------------------

    getRoomNeighbors(roomIndex, rooms) {
        const room = rooms[roomIndex];
        const neighbors = [];

        for (let i = 0; i < rooms.length; i++) {
            if (i === roomIndex) continue;

            const other = rooms[i];

            const dx = Math.abs(room.column - other.column);

            const dy = Math.abs(room.row - other.row);

            if (dx + dy === 1) {
                neighbors.push(i);
            }
        }

        return neighbors;
    }

    shuffle(array) {
        const result = [...array];

        for (let i = result.length - 1; i > 0; i--) {
            const j = this.randomInt(0, i);

            [result[i], result[j]] = [result[j], result[i]];
        }

        return result;
    }

    generateConnections(rooms) {
        if (rooms.length <= 1) {
            return [];
        }

        // A randomized depth-first spanning tree guarantees
        // that every selected room is connected.
        const visited = new Set();
        const treeEdges = [];
        const treeEdgeKeys = new Set();

        const start = this.randomInt(0, rooms.length - 1);
        const stack = [start];

        visited.add(start);

        while (stack.length > 0) {
            const current = stack[stack.length - 1];

            const neighbors = this.shuffle(
                this.getRoomNeighbors(current, rooms),
            ).filter((index) => !visited.has(index));

            if (neighbors.length === 0) {
                stack.pop();
                continue;
            }

            const next = neighbors[0];

            visited.add(next);
            stack.push(next);

            treeEdges.push({
                from: current,
                to: next,
            });

            treeEdgeKeys.add(this.getConnectionKey(current, next));
        }

        // Extra edges create loops and alternate routes.
        const possibleLoops = [];

        for (let i = 0; i < rooms.length; i++) {
            for (const neighbor of this.getRoomNeighbors(i, rooms)) {
                if (neighbor <= i) continue;

                const key = this.getConnectionKey(i, neighbor);

                if (!treeEdgeKeys.has(key)) {
                    possibleLoops.push({
                        from: i,
                        to: neighbor,
                    });
                }
            }
        }

        for (const edge of this.shuffle(possibleLoops)) {
            if (this.random() < this.extraConnectionChance) {
                treeEdges.push(edge);
            }
        }

        return treeEdges;
    }

    getConnectionKey(a, b) {
        return a < b ? `${a},${b}` : `${b},${a}`;
    }

    // --------------------------------------------------
    // CORRIDOR GENERATION
    // --------------------------------------------------

    chooseCorridorStyle() {
        const roll = this.randomInt(0, 99);

        if (roll < 35) return "l-shaped";
        if (roll < 60) return "bent";
        if (roll < 80) return "winding";

        return "wide";
    }

    createCorridorPath(firstRoom, secondRoom, style = "l-shaped") {
        const start = this.center(firstRoom);
        const end = this.center(secondRoom);

        if (style === "l-shaped" || style === "wide") {
            const horizontalFirst = this.random() < 0.5;

            return this.createOrthogonalPath(start, end, horizontalFirst);
        }

        if (style === "bent") {
            const waypoint = {
                x: this.randomInt(
                    Math.min(start.x, end.x),
                    Math.max(start.x, end.x),
                ),
                y: this.randomInt(
                    Math.min(start.y, end.y),
                    Math.max(start.y, end.y),
                ),
            };

            return this.joinPaths([start, waypoint, end]);
        }

        if (style === "winding") {
            const firstWaypoint = {
                x: Math.round(start.x + (end.x - start.x) / 3),
                y: this.randomInt(
                    Math.min(start.y, end.y),
                    Math.max(start.y, end.y),
                ),
            };

            const secondWaypoint = {
                x: Math.round(start.x + (2 * (end.x - start.x)) / 3),
                y: this.randomInt(
                    Math.min(start.y, end.y),
                    Math.max(start.y, end.y),
                ),
            };

            return this.joinPaths([start, firstWaypoint, secondWaypoint, end]);
        }

        throw new RangeError(`Unknown corridor style: ${style}`);
    }

    createOrthogonalPath(start, end, horizontalFirst) {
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

    joinPaths(waypoints) {
        const path = [];

        for (let i = 0; i < waypoints.length - 1; i++) {
            const start = waypoints[i];
            const end = waypoints[i + 1];

            const segment = this.createOrthogonalPath(
                start,
                end,
                this.random() < 0.5,
            );

            // Avoid duplicating the connecting waypoint.
            if (i > 0) {
                segment.shift();
            }

            path.push(...segment);
        }

        return path;
    }

    getCorridorSidePosition(path, index) {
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

    isAdjacentToRoom(position, room) {
        const neighbors = [
            { x: position.x + 1, y: position.y },
            { x: position.x - 1, y: position.y },
            { x: position.x, y: position.y + 1 },
            { x: position.x, y: position.y - 1 },
        ];

        return neighbors.some((neighbor) => this.isInsideRoom(neighbor, room));
    }

    findRoomExitIndex(path, room, fromEnd = false) {
        const start = fromEnd ? path.length - 1 : 0;
        const direction = fromEnd ? -1 : 1;

        for (let i = start; i >= 0 && i < path.length; i += direction) {
            if (!this.isInsideRoom(path[i], room)) {
                return i;
            }
        }

        return -1;
    }

    carveCorridor(world, path, width = 1, rooms = [], endpointRooms = []) {
        const entranceIndices = new Map();

        if (endpointRooms.length >= 2) {
            entranceIndices.set(
                endpointRooms[0],
                this.findRoomExitIndex(path, endpointRooms[0], false),
            );

            entranceIndices.set(
                endpointRooms[1],
                this.findRoomExitIndex(path, endpointRooms[1], true),
            );
        }

        for (let i = 0; i < path.length; i++) {
            const position = path[i];

            world.setTerrain(position.x, position.y, DUNGEON_TERRAIN.FLOOR);

            if (width <= 1 || path.length <= 1) {
                continue;
            }

            const extraPosition = this.getCorridorSidePosition(path, i);

            if (
                extraPosition.x <= 0 ||
                extraPosition.x >= this.width - 1 ||
                extraPosition.y <= 0 ||
                extraPosition.y >= this.height - 1
            ) {
                continue;
            }

            // Never carve corridor width into an existing room.
            if (rooms.some((room) => this.isInsideRoom(extraPosition, room))) {
                continue;
            }

            const adjacentRooms = rooms.filter((room) =>
                this.isAdjacentToRoom(extraPosition, room),
            );

            if (adjacentRooms.length > 0) {
                // Widening beside a room is allowed only at the
                // intentional entrance of one of this corridor's
                // two connected rooms.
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

    isRoomBoundaryTile(position, room) {
        if (!this.isInsideRoom(position, room)) {
            return false;
        }

        return this.isAdjacentToRoomBoundary(position, room);
    }

    isAdjacentToRoomBoundary(position, room) {
        const neighbors = [
            { x: position.x + 1, y: position.y },
            { x: position.x - 1, y: position.y },
            { x: position.x, y: position.y + 1 },
            { x: position.x, y: position.y - 1 },
        ];

        return neighbors.some((neighbor) => !this.isInsideRoom(neighbor, room));
    }

    isWalkableDoorApproach(world, position) {
        const terrain = world.getTile(position.x, position.y).terrainId;

        return (
            terrain === DUNGEON_TERRAIN.FLOOR ||
            terrain === DUNGEON_TERRAIN.DOOR ||
            terrain === DUNGEON_TERRAIN.OPEN_DOOR ||
            terrain === DUNGEON_TERRAIN.STAIRS_UP ||
            terrain === DUNGEON_TERRAIN.STAIRS_DOWN
        );
    }

    isValidDoorPosition(world, path, index, rooms) {
        const position = path[index];

        // Doors cannot be inside rooms.
        if (rooms.some((room) => this.isInsideRoom(position, room))) {
            return false;
        }

        const previous = path[index - 1];
        const next = path[index + 1];

        if (!previous || !next) {
            return false;
        }

        // Determine the direction in which the corridor enters
        // this tile. The walls must flank that direction.
        const dx = position.x - previous.x;
        const dy = position.y - previous.y;

        let wallA;
        let wallB;
        let approachA;
        let approachB;

        if (dx !== 0) {
            // Horizontal corridor: walls above and below.
            wallA = { x: position.x, y: position.y - 1 };
            wallB = { x: position.x, y: position.y + 1 };

            approachA = { x: position.x - 1, y: position.y };
            approachB = { x: position.x + 1, y: position.y };
        } else if (dy !== 0) {
            // Vertical corridor: walls left and right.
            wallA = { x: position.x - 1, y: position.y };
            wallB = { x: position.x + 1, y: position.y };

            approachA = { x: position.x, y: position.y - 1 };
            approachB = { x: position.x, y: position.y + 1 };
        } else {
            return false;
        }

        const terrainA = world.getTile(wallA.x, wallA.y).terrainId;
        const terrainB = world.getTile(wallB.x, wallB.y).terrainId;

        // Both opposite sides must be actual walls.
        if (
            terrainA !== DUNGEON_TERRAIN.WALL ||
            terrainB !== DUNGEON_TERRAIN.WALL
        ) {
            return false;
        }

        // Both ends of the doorway must connect to walkable space.
        return (
            this.isWalkableDoorApproach(world, approachA) &&
            this.isWalkableDoorApproach(world, approachB)
        );
    }

    findRoomEntrance(path, room, fromEnd, world, rooms = []) {
        const start = fromEnd ? path.length - 1 : 0;
        const direction = fromEnd ? -1 : 1;

        for (let i = start; i >= 0 && i < path.length; i += direction) {
            const position = path[i];

            if (this.isInsideRoom(position, room)) {
                continue;
            }

            // This is the first corridor tile outside the room.
            // Only place a door here; never search farther down
            // the corridor for a more convenient position.
            if (this.isValidDoorPosition(world, path, i, rooms)) {
                return [{ ...position }];
            }

            return null;
        }

        return null;
    }

    // --------------------------------------------------
    // STAIR PLACEMENT
    // --------------------------------------------------

    findFarthestRooms(rooms, connections) {
        if (rooms.length <= 1) {
            return [0, 0];
        }

        const adjacency = rooms.map(() => []);

        for (const edge of connections) {
            adjacency[edge.from].push(edge.to);
            adjacency[edge.to].push(edge.from);
        }

        let bestPair = [0, 1];
        let greatestDistance = -1;

        for (let start = 0; start < rooms.length; start++) {
            const distances = new Array(rooms.length).fill(-1);
            const queue = [start];

            distances[start] = 0;

            for (let i = 0; i < queue.length; i++) {
                const current = queue[i];

                for (const neighbor of adjacency[current]) {
                    if (distances[neighbor] !== -1) continue;

                    distances[neighbor] = distances[current] + 1;
                    queue.push(neighbor);
                }
            }

            for (let target = start + 1; target < rooms.length; target++) {
                if (distances[target] > greatestDistance) {
                    greatestDistance = distances[target];
                    bestPair = [start, target];
                }
            }
        }

        return bestPair;
    }

    placeStairs(world, rooms, connections = []) {
        const [upIndex, downIndex] = this.findFarthestRooms(rooms, connections);

        const up = this.center(rooms[upIndex]);
        let down = this.center(rooms[downIndex]);

        if (up.x === down.x && up.y === down.y) {
            const room = rooms[upIndex];

            down = {
                x: room.x + room.width - 1,
                y: room.y + room.height - 1,
            };
        }

        world.setTerrain(up.x, up.y, DUNGEON_TERRAIN.STAIRS_UP);

        world.setTerrain(down.x, down.y, DUNGEON_TERRAIN.STAIRS_DOWN);

        return {
            up,
            down: { ...down },
        };
    }
}
