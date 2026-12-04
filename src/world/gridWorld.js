/**
 * 3D tile grid storing per-cell terrain IDs and arbitrary cloned metadata.
 */
export class GridWorld {
    /**
     * Allocates a `width` × `height` × `depth` grid initialized with `defaultTerrain`.
     */
    constructor(width, height, depth = 1, defaultTerrain = "floor") {
        for (const [name, value] of Object.entries({ width, height, depth })) {
            if (!Number.isInteger(value) || value <= 0) {
                throw new RangeError(`${name} must be a positive integer.`);
            }
        }

        if (typeof defaultTerrain !== "string" || !defaultTerrain.trim()) {
            throw new TypeError("Default terrain must be a non-empty string.");
        }

        this.width = width;
        this.height = height;
        this.depth = depth;

        this.tiles = Array.from({ length: depth }, () =>
            Array.from({ length: height }, () =>
                Array.from({ length: width }, () => ({
                    terrainId: defaultTerrain,
                    data: {},
                })),
            ),
        );
    }

    /** Returns true if `(x, y, z)` are integers within the grid bounds. */
    isInBounds(x, y, z = 0) {
        return (
            Number.isInteger(x) &&
            Number.isInteger(y) &&
            Number.isInteger(z) &&
            x >= 0 &&
            x < this.width &&
            y >= 0 &&
            y < this.height &&
            z >= 0 &&
            z < this.depth
        );
    }

    /**
     * Returns the terrain ID at (x, y, z) without cloning tile metadata.
     */
    getTerrain(x, y, z = 0) {
        if (!this.isInBounds(x, y, z)) return null;
        return this.tiles[z][y][x].terrainId;
    }

    /** Returns a deep-cloned copy of the tile at `(x, y, z)`, or null if out of bounds. */
    getTile(x, y, z = 0) {
        if (!this.isInBounds(x, y, z)) return null;
        return structuredClone(this.tiles[z][y][x]);
    }

    /** Updates the terrain ID at `(x, y, z)`, preserving existing tile metadata. */
    setTerrain(x, y, terrainId, z = 0) {
        if (!this.isInBounds(x, y, z)) {
            throw new RangeError("Tile coordinates are outside the world.");
        }

        if (typeof terrainId !== "string" || !terrainId.trim()) {
            throw new TypeError("Terrain ID must be a non-empty string.");
        }

        this.tiles[z][y][x].terrainId = terrainId;
    }

    /** Stores a deep-cloned metadata value under `key` on the tile at `(x, y, z)`. */
    setTileData(x, y, key, value, z = 0) {
        if (!this.isInBounds(x, y, z)) {
            throw new RangeError("Tile coordinates are outside the world.");
        }

        if (typeof key !== "string" || !key.trim()) {
            throw new TypeError("Tile data key must be a non-empty string.");
        }

        this.tiles[z][y][x].data[key] = structuredClone(value);
    }

    /** Returns all in-bounds neighboring coordinates (4-way or 8-way) at depth `z`. */
    getNeighbors(x, y, z = 0, includeDiagonals = false) {
        if (!this.isInBounds(x, y, z)) return [];

        const offsets = includeDiagonals
            ? [
                  [-1, -1],
                  [0, -1],
                  [1, -1],
                  [-1, 0],
                  [1, 0],
                  [-1, 1],
                  [0, 1],
                  [1, 1],
              ]
            : [
                  [0, -1],
                  [-1, 0],
                  [1, 0],
                  [0, 1],
              ];

        return offsets
            .map(([dx, dy]) => ({
                x: x + dx,
                y: y + dy,
                z,
            }))
            .filter((position) =>
                this.isInBounds(position.x, position.y, position.z),
            );
    }
}
