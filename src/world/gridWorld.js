export class GridWorld {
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

    getTile(x, y, z = 0) {
        if (!this.isInBounds(x, y, z)) return null;
        return structuredClone(this.tiles[z][y][x]);
    }

    setTerrain(x, y, terrainId, z = 0) {
        if (!this.isInBounds(x, y, z)) {
            throw new RangeError("Tile coordinates are outside the world.");
        }

        if (typeof terrainId !== "string" || !terrainId.trim()) {
            throw new TypeError("Terrain ID must be a non-empty string.");
        }

        this.tiles[z][y][x].terrainId = terrainId;
    }

    setTileData(x, y, key, value, z = 0) {
        if (!this.isInBounds(x, y, z)) {
            throw new RangeError("Tile coordinates are outside the world.");
        }

        if (typeof key !== "string" || !key.trim()) {
            throw new TypeError("Tile data key must be a non-empty string.");
        }

        this.tiles[z][y][x].data[key] = structuredClone(value);
    }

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
