import {
    DEFAULT_ENEMY_COLOR,
    PLAYER_COLOR,
    getTerrainRenderColor,
} from "./renderPalette.js";

/**
 * Renders the ASCII dungeon grid, visible enemies, and player glyph onto an
 * HTML5 2D canvas with DPR scaling and dead-zone camera tracking.
 */
export class DungeonRenderer {
    constructor(canvas, glyphs) {
        this.canvas = canvas;
        this.context = canvas.getContext("2d");
        this.glyphs = glyphs;

        if (!this.context) {
            throw new Error("Could not initialize Canvas 2D context.");
        }

        // Display settings, measured in CSS pixels.
        this.tileSize = 32;
        this.fontSize = 26;

        // Camera position is measured in world tiles.
        this.cameraX = 0;
        this.cameraY = 0;
        this.cameraInitialized = false;
        this.cameraNeedsRecenter = true;

        // Assigned by main.js once the render function exists.
        this.onResize = null;

        this.resize();

        // Resizing clears the canvas, so redraw immediately afterward.
        this.resizeObserver = new ResizeObserver(() => {
            this.resize();
            this.onResize?.();
        });

        this.resizeObserver.observe(this.canvas);
    }

    /** Synchronizes canvas backing buffer size with CSS dimensions and devicePixelRatio. */
    resize() {
        const rect = this.canvas.getBoundingClientRect();
        const pixelRatio = window.devicePixelRatio || 1;

        this.canvas.width = Math.max(1, Math.round(rect.width * pixelRatio));

        this.canvas.height = Math.max(1, Math.round(rect.height * pixelRatio));

        this.context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

        this.cameraNeedsRecenter = true;
    }

    /**
     * Adjusts `(cameraX, cameraY)` to keep the player within the central dead zone
     * while clamping the viewport to the world boundaries.
     */
    updateCamera(player, world, columns, rows) {
        const maxCameraX = Math.max(0, world.width - columns);
        const maxCameraY = Math.max(0, world.height - rows);

        // Center the player initially and whenever the viewport changes.
        if (!this.cameraInitialized || this.cameraNeedsRecenter) {
            this.cameraX = Math.floor(player.x - columns / 2);
            this.cameraY = Math.floor(player.y - rows / 2);

            this.cameraInitialized = true;
            this.cameraNeedsRecenter = false;
        }

        // Keep the camera inside the world.
        this.cameraX = Math.max(0, Math.min(this.cameraX, maxCameraX));

        this.cameraY = Math.max(0, Math.min(this.cameraY, maxCameraY));

        // The player can move within the central 40% of the screen.
        // The camera starts following when they approach the outer 30%.
        const marginX = Math.min(
            Math.floor((columns - 1) / 2),
            Math.floor(columns * 0.3),
        );

        const marginY = Math.min(
            Math.floor((rows - 1) / 2),
            Math.floor(rows * 0.3),
        );

        const leftBoundary = this.cameraX + marginX;
        const rightBoundary = this.cameraX + columns - marginX - 1;

        const topBoundary = this.cameraY + marginY;
        const bottomBoundary = this.cameraY + rows - marginY - 1;

        if (player.x < leftBoundary) {
            this.cameraX = player.x - marginX;
        } else if (player.x > rightBoundary) {
            this.cameraX = player.x - (columns - marginX - 1);
        }

        if (player.y < topBoundary) {
            this.cameraY = player.y - marginY;
        } else if (player.y > bottomBoundary) {
            this.cameraY = player.y - (rows - marginY - 1);
        }

        // Clamp again after following the player.
        this.cameraX = Math.max(0, Math.min(this.cameraX, maxCameraX));

        this.cameraY = Math.max(0, Math.min(this.cameraY, maxCameraY));
    }

    /** Returns the current camera viewport rectangle in world tile coordinates. */
    getViewportBounds() {
        const rect = this.canvas.getBoundingClientRect();

        return {
            x: this.cameraX,
            y: this.cameraY,
            width: rect.width / this.tileSize,
            height: rect.height / this.tileSize,
        };
    }

    /** Converts a world tile `(x, y)` center into viewport-relative CSS pixel coordinates. */
    getTileScreenPosition(x, y) {
        const rect = this.canvas.getBoundingClientRect();

        return {
            x: rect.left + (x - this.cameraX + 0.5) * this.tileSize,
            y: rect.top + (y - this.cameraY + 0.5) * this.tileSize,
        };
    }

    /** Draws explored/visible terrain, currently visible enemies, and the player `@`. */
    render(
        world,
        player,
        enemies = [],
        {
            visibleTiles = new Set(),
            exploredTiles = new Set(),
            groundItems = [],
            revealAll = false,
        } = {},
    ) {
        const rect = this.canvas.getBoundingClientRect();
        const pixelRatio = window.devicePixelRatio || 1;

        const targetWidth = Math.max(1, Math.round(rect.width * pixelRatio));

        const targetHeight = Math.max(1, Math.round(rect.height * pixelRatio));

        if (
            this.canvas.width !== targetWidth ||
            this.canvas.height !== targetHeight
        ) {
            this.canvas.width = targetWidth;
            this.canvas.height = targetHeight;
        }

        const ctx = this.context;

        ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

        ctx.fillStyle = "#080808";
        ctx.fillRect(0, 0, rect.width, rect.height);

        // Calculate how many world tiles fit in the viewport.
        const columns = Math.max(1, Math.ceil(rect.width / this.tileSize));

        const rows = Math.max(1, Math.ceil(rect.height / this.tileSize));

        this.updateCamera(player, world, columns, rows);

        // Keep the glyph dimensions independent of screen dimensions.
        ctx.font = `${this.fontSize}px monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        const tileKey = (x, y, z = 0) => `${x},${y},${z}`;

        const startX = this.cameraX;
        const startY = this.cameraY;

        const endX = Math.min(world.width, startX + columns);
        const endY = Math.min(world.height, startY + rows);

        // Draw only the portion of the dungeon inside the camera.
        for (let y = startY; y < endY; y++) {
            for (let x = startX; x < endX; x++) {
                const key = tileKey(x, y);

                const visible = revealAll || visibleTiles.has(key);

                const explored = exploredTiles.has(key);

                if (!visible && !explored) {
                    continue;
                }

                const terrainId =
                    typeof world.getTerrain === "function"
                        ? world.getTerrain(x, y)
                        : world.getTile(x, y)?.terrainId;
                const glyph = this.glyphs[terrainId] ?? "?";

                ctx.fillStyle = getTerrainRenderColor(terrainId, visible);

                ctx.fillText(
                    glyph,
                    (x - this.cameraX + 0.5) * this.tileSize,
                    (y - this.cameraY + 0.5) * this.tileSize,
                );
            }
        }

        // Draw visible or remembered ground items underneath actors.
        for (const itemEntry of groundItems) {
            const key = tileKey(itemEntry.x, itemEntry.y, itemEntry.z ?? 0);
            const visible = revealAll || visibleTiles.has(key);
            const explored = exploredTiles.has(key);
            if (!visible && !explored) continue;

            if (
                itemEntry.x < startX ||
                itemEntry.x >= endX ||
                itemEntry.y < startY ||
                itemEntry.y >= endY
            ) {
                continue;
            }

            ctx.fillStyle = visible ? (itemEntry.color ?? "#ffd166") : "#666666";
            ctx.fillText(
                itemEntry.glyph ?? "?",
                (itemEntry.x - this.cameraX + 0.5) * this.tileSize,
                (itemEntry.y - this.cameraY + 0.5) * this.tileSize,
            );
        }

        // Draw currently visible enemies.
        for (const enemy of enemies) {
            const key = tileKey(enemy.x, enemy.y, enemy.z);

            if (!revealAll && !visibleTiles.has(key)) {
                continue;
            }

            // Don't draw enemies outside the camera.
            if (
                enemy.x < startX ||
                enemy.x >= endX ||
                enemy.y < startY ||
                enemy.y >= endY
            ) {
                continue;
            }

            ctx.fillStyle = enemy.color ?? DEFAULT_ENEMY_COLOR;

            ctx.fillText(
                enemy.glyph,
                (enemy.x - this.cameraX + 0.5) * this.tileSize,
                (enemy.y - this.cameraY + 0.5) * this.tileSize,
            );
        }

        // Draw the player last.
        ctx.fillStyle = PLAYER_COLOR;

        ctx.fillText(
            "@",
            (player.x - this.cameraX + 0.5) * this.tileSize,
            (player.y - this.cameraY + 0.5) * this.tileSize,
        );
    }

    /** Returns the foreground color for currently visible tiles of `terrainId`. */
    getTerrainColor(terrainId) {
        return getTerrainRenderColor(terrainId, true);
    }

    /** Returns the dimmed foreground color for previously explored tiles of `terrainId`. */
    getExploredTerrainColor(terrainId) {
        return getTerrainRenderColor(terrainId, false);
    }

    /** Clears the dungeon canvas cleanly (used on Main Menu). */
    clear() {
        const rect = this.canvas.getBoundingClientRect();
        const pixelRatio = window.devicePixelRatio || 1;
        this.context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
        this.context.fillStyle = "#080808";
        this.context.fillRect(0, 0, rect.width, rect.height);
    }

    /** Resets camera centering state so the next run centers on the player. */
    resetCamera() {
        this.cameraInitialized = false;
        this.cameraNeedsRecenter = true;
    }

    /** Disconnects the canvas `ResizeObserver` when tearing down the renderer. */
    destroy() {
        this.resizeObserver?.disconnect();
    }
}
