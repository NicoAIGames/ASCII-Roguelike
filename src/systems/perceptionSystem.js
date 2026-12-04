/**
 * Computes line-of-sight and visible tile sets on the grid using Chebyshev
 * range checks, Bresenham line traversal, and terrain vision opacity.
 */
export class PerceptionSystem {
    /**
     * @param {object} options
     * @param {object} options.spatialIndex - Spatial index providing `world`.
     * @param {object} options.terrainRegistry - Registry providing terrain vision properties.
     */
    constructor({ spatialIndex, terrainRegistry }) {
        if (!spatialIndex || !terrainRegistry) {
            throw new TypeError(
                "PerceptionSystem requires a SpatialIndex and TerrainRegistry.",
            );
        }

        this.spatialIndex = spatialIndex;
        this.world = spatialIndex.world;
        this.terrainRegistry = terrainRegistry;
    }

    /**
     * Determines whether `observer` can see `target` within `range` (Chebyshev
     * distance) on the same z-level with unobstructed line of sight.
     *
     * @param {{x: number, y: number, z: number}} observer - Origin coordinates.
     * @param {{x: number, y: number, z: number}} target - Target coordinates.
     * @param {number} range - Non-negative integer sight radius.
     * @returns {boolean}
     */
    canSee(observer, target, range) {
        if (
            !observer ||
            !target ||
            !Number.isInteger(range) ||
            range < 0 ||
            observer.z !== target.z
        ) {
            return false;
        }

        const distance = Math.max(
            Math.abs(target.x - observer.x),
            Math.abs(target.y - observer.y),
        );

        if (distance > range) return false;

        return this.hasLineOfSight(observer, target);
    }

    /**
     * Returns the set of `"x,y,z"` tile keys visible to `observer` within
     * the square bounding box of `range`.
     *
     * @param {{x: number, y: number, z: number}} observer - Origin coordinates.
     * @param {number} range - Non-negative integer sight radius.
     * @returns {Set<string>} Visible tile keys.
     */
    getVisibleTiles(observer, range) {
        if (!observer || !Number.isInteger(range) || range < 0) {
            throw new TypeError("Invalid vision origin or range.");
        }

        const visible = new Set();

        for (let y = observer.y - range; y <= observer.y + range; y++) {
            for (let x = observer.x - range; x <= observer.x + range; x++) {
                if (!this.world.isInBounds(x, y, observer.z)) {
                    continue;
                }

                const target = { x, y, z: observer.z };

                if (this.canSee(observer, target, range)) {
                    visible.add(this.getTileKey(x, y, observer.z));
                }
            }
        }

        return visible;
    }

    /**
     * Checks unobstructed line of sight between `start` and `end` on the same
     * depth, blocking diagonal steps pinched between two opaque tiles and
     * intermediate opaque tiles while still allowing visibility of the `end` tile itself.
     *
     * @param {{x: number, y: number, z: number}} start - Origin coordinates.
     * @param {{x: number, y: number, z: number}} end - Target coordinates.
     * @returns {boolean}
     */
    hasLineOfSight(start, end) {
        if (start.z !== end.z || !this.world.isInBounds(end.x, end.y, end.z)) {
            return false;
        }

        const points = this.getLinePoints(start.x, start.y, end.x, end.y);

        for (let i = 1; i < points.length; i++) {
            const previous = points[i - 1];
            const current = points[i];
            const isTarget = i === points.length - 1;

            const dx = current.x - previous.x;
            const dy = current.y - previous.y;

            // Prevent vision through a completely blocked diagonal corner.
            if (dx !== 0 && dy !== 0) {
                const horizontalBlocked = this.isOpaque(
                    previous.x + dx,
                    previous.y,
                    start.z,
                );

                const verticalBlocked = this.isOpaque(
                    previous.x,
                    previous.y + dy,
                    start.z,
                );

                if (horizontalBlocked && verticalBlocked) {
                    return false;
                }
            }

            // The target tile itself can be visible even if opaque.
            if (!isTarget && this.isOpaque(current.x, current.y, start.z)) {
                return false;
            }
        }

        return true;
    }

    /**
     * Returns true if `(x, y, z)` is out of bounds, has unknown terrain, or has
     * vision opacity `>= 1`.
     *
     * @param {number} x - Tile x-coordinate.
     * @param {number} y - Tile y-coordinate.
     * @param {number} z - Dungeon level.
     * @returns {boolean}
     */
    isOpaque(x, y, z) {
        if (!this.world.isInBounds(x, y, z)) return true;

        const terrainId =
            typeof this.world.getTerrain === "function"
                ? this.world.getTerrain(x, y, z)
                : this.world.getTile(x, y, z)?.terrainId;
        const terrain = this.terrainRegistry.get(terrainId);

        if (!terrain) return true;

        return (terrain.vision?.opacity ?? 1) >= 1;
    }

    /**
     * Generates discrete grid coordinates from `(x0, y0)` to `(x1, y1)`
     * inclusive using Bresenham's line algorithm.
     *
     * @param {number} x0 - Start x-coordinate.
     * @param {number} y0 - Start y-coordinate.
     * @param {number} x1 - End x-coordinate.
     * @param {number} y1 - End y-coordinate.
     * @returns {Array<{x: number, y: number}>}
     */
    getLinePoints(x0, y0, x1, y1) {
        const points = [];

        const dx = Math.abs(x1 - x0);
        const dy = Math.abs(y1 - y0);

        const sx = x0 < x1 ? 1 : -1;
        const sy = y0 < y1 ? 1 : -1;

        let error = dx - dy;

        while (true) {
            points.push({ x: x0, y: y0 });

            if (x0 === x1 && y0 === y1) break;

            const doubledError = 2 * error;

            if (doubledError > -dy) {
                error -= dy;
                x0 += sx;
            }

            if (doubledError < dx) {
                error += dx;
                y0 += sy;
            }
        }

        return points;
    }

    /**
     * Formats coordinates into the canonical `"x,y,z"` tile key string.
     *
     * @param {number} x
     * @param {number} y
     * @param {number} [z=0]
     * @returns {string}
     */
    getTileKey(x, y, z = 0) {
        return `${x},${y},${z}`;
    }
}
