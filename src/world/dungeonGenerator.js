import { SeededRandom, normalizeSeed } from "./seededRandom.js";
import { GridWorld } from "./gridWorld.js";
import { DUNGEON_TERRAIN, DUNGEON_GLYPHS } from "./dungeonConstants.js";
import { chooseRoomShape, createRoomFloorTiles } from "./roomShapeGenerator.js";
import {
    carveCorridor as carveCorridorPath,
    chooseCorridorStyle,
    createCorridorPath,
    findRoomEntrance,
    isInsideRoom,
    isRoomBoundaryTile,
    roomCenter,
} from "./corridorGenerator.js";

export { DUNGEON_TERRAIN, DUNGEON_GLYPHS };

/**
 * Procedurally generates a single connected dungeon floor on a `GridWorld`
 * using a sectioned grid layout, varied room shapes, corridors, doors, and stairs.
 */
export class DungeonGenerator {
    /**
     * Validates dungeon configuration and partitions the floor into grid sections
     * sized to guarantee non-overlapping room placement with 1-tile outer walls.
     */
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

        // Aspect-aware grid partitioning so sections remain roughly proportional.
        this.columns = Math.ceil(Math.sqrt((maxRooms * width) / height));
        this.rows = Math.ceil(maxRooms / this.columns);
        this.sectionWidth = Math.floor((width - 2) / this.columns);
        this.sectionHeight = Math.floor((height - 2) / this.rows);

        // Each section needs 1 tile of padding around the smallest possible room.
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

    /** Returns a deterministic floating-point number in [0, 1). */
    random() {
        return this.randomGenerator.next();
    }

    /** Returns a deterministic integer in the inclusive range [min, max]. */
    randomInt(min, max) {
        return this.randomGenerator.nextInt(min, max);
    }

    /**
     * Generates a complete dungeon floor: rooms, spanning corridors plus loops,
     * validated entrance doors, and upward/downward stairs.
     */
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
        const entranceRequests = [];
        const rng = {
            random: () => this.random(),
            randomInt: (min, max) => this.randomInt(min, max),
        };

        for (const connection of connections) {
            const first = rooms[connection.from];
            const second = rooms[connection.to];

            const style = chooseCorridorStyle(rng.randomInt);
            const corridorWidth = style === "wide" ? 2 : 1;
            const path = createCorridorPath(first, second, style, rng);

            carveCorridorPath({
                world,
                path,
                width: corridorWidth,
                rooms,
                endpointRooms: [first, second],
                boundsWidth: this.width,
                boundsHeight: this.height,
            });

            entranceRequests.push({ path, room: first, fromEnd: false });
            entranceRequests.push({ path, room: second, fromEnd: true });
        }

        // Validate entrances against the final corridor layout.
        const uniqueDoors = new Map();

        for (const request of entranceRequests) {
            const entrance = findRoomEntrance(
                request.path,
                request.room,
                request.fromEnd,
                world,
                rooms,
            );

            if (!entrance) continue;

            for (const door of entrance) {
                uniqueDoors.set(`${door.x},${door.y}`, door);
            }
        }

        for (const door of uniqueDoors.values()) {
            world.setTerrain(door.x, door.y, DUNGEON_TERRAIN.DOOR);
        }

        const stairs = this.placeStairs(world, rooms, connections);

        return { world, rooms, stairs, connections, sections };
    }

    /** Builds the full grid of non-overlapping rectangular sections inside the outer wall border. */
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

    /** Returns all sections orthogonally adjacent to `section`. */
    getSectionNeighbors(section, sections) {
        return sections.filter(
            (candidate) =>
                Math.abs(candidate.column - section.column) +
                    Math.abs(candidate.row - section.row) ===
                1,
        );
    }

    /**
     * Grows a contiguous subset of up to `maxRooms` sections via randomized
     * frontier expansion so all placed rooms form a single connected region.
     */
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

    /** Places one randomly sized and shaped room inside each selected section. */
    generateRooms(sections = this.selectConnectedSections()) {
        const rooms = [];
        const rng = {
            random: () => this.random(),
            randomInt: (min, max) => this.randomInt(min, max),
        };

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
                shape: chooseRoomShape(rng.randomInt),
            };

            room.floorTiles = createRoomFloorTiles(room, rng);
            room.floorTileKeys = new Set(
                room.floorTiles.map((tile) => `${tile.x},${tile.y}`),
            );

            rooms.push(room);
        }

        return rooms;
    }

    /** Carves all floor tiles belonging to `room` into `world`. */
    carveRoom(world, room) {
        for (const tile of room.floorTiles) {
            world.setTerrain(tile.x, tile.y, DUNGEON_TERRAIN.FLOOR);
        }
    }

    /** Returns the center coordinates of `room`. */
    center(room) {
        return roomCenter(room);
    }

    /** Checks whether `position` lies on one of `room`'s floor tiles. */
    isInsideRoom(position, room) {
        return isInsideRoom(position, room);
    }

    /** Checks whether `position` lies on the outer floor boundary of `room`. */
    isRoomBoundaryTile(position, room) {
        return isRoomBoundaryTile(position, room);
    }

    /** Returns indices of rooms occupying sections orthogonally adjacent to `roomIndex`. */
    getRoomNeighbors(roomIndex, rooms) {
        const room = rooms[roomIndex];
        const neighbors = [];

        for (let i = 0; i < rooms.length; i++) {
            if (i === roomIndex) continue;
            const other = rooms[i];

            if (
                Math.abs(room.column - other.column) +
                    Math.abs(room.row - other.row) ===
                1
            ) {
                neighbors.push(i);
            }
        }

        return neighbors;
    }

    /** Returns a new deterministically shuffled copy of `array`. */
    shuffle(array) {
        const result = [...array];

        for (let i = result.length - 1; i > 0; i--) {
            const j = this.randomInt(0, i);
            [result[i], result[j]] = [result[j], result[i]];
        }

        return result;
    }

    /**
     * Builds a spanning tree across all rooms via randomized DFS, then adds
     * optional loop edges according to `extraConnectionChance`.
     */
    generateConnections(rooms) {
        if (rooms.length <= 1) return [];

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

            treeEdges.push({ from: current, to: next });
            treeEdgeKeys.add(this.getConnectionKey(current, next));
        }

        const possibleLoops = [];

        for (let i = 0; i < rooms.length; i++) {
            for (const neighbor of this.getRoomNeighbors(i, rooms)) {
                if (neighbor <= i) continue;

                const key = this.getConnectionKey(i, neighbor);
                if (!treeEdgeKeys.has(key)) {
                    possibleLoops.push({ from: i, to: neighbor });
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

    /** Produces an order-independent lookup key for an undirected room edge. */
    getConnectionKey(a, b) {
        return a < b ? `${a},${b}` : `${b},${a}`;
    }

    /**
     * Finds the pair of rooms with the greatest graph distance (tree/network diameter)
     * using all-pairs BFS over the room connection graph.
     */
    findFarthestRooms(rooms, connections) {
        if (rooms.length <= 1) return [0, 0];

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

    /**
     * Places upward and downward staircases in the two farthest rooms
     * (falling back to opposite corners if only a single room exists).
     */
    placeStairs(world, rooms, connections = []) {
        const [upIndex, downIndex] = this.findFarthestRooms(rooms, connections);

        const up = roomCenter(rooms[upIndex]);
        let down = roomCenter(rooms[downIndex]);

        if (up.x === down.x && up.y === down.y) {
            const room = rooms[upIndex];
            down = {
                x: room.x + room.width - 1,
                y: room.y + room.height - 1,
            };
        }

        world.setTerrain(up.x, up.y, DUNGEON_TERRAIN.STAIRS_UP);
        world.setTerrain(down.x, down.y, DUNGEON_TERRAIN.STAIRS_DOWN);

        return { up, down: { ...down } };
    }
}
