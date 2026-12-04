import { PLAYER_COLOR, getTerrainRenderColor } from "./renderPalette.js";

/**
 * Renders a scaled-to-fit overview of explored dungeon terrain, the active
 * camera viewport rectangle, and the player's position on a minimap canvas.
 */
export class MinimapRenderer {
    constructor(canvas) {
        if (!canvas) {
            throw new TypeError("MinimapRenderer requires a canvas.");
        }

        this.canvas = canvas;
        this.context = canvas.getContext("2d");

        if (!this.context) {
            throw new Error("Could not initialize minimap Canvas 2D context.");
        }

        this.padding = 8;
    }

    /** Redraws the minimap for the player's current Z-plane and optional camera viewport. */
    render(world, player, visibleTiles, exploredTiles, viewport = null) {
        if (!world || !player || !visibleTiles || !exploredTiles) {
            throw new TypeError("Invalid minimap render arguments.");
        }

        const rect = this.canvas.getBoundingClientRect();
        const pixelRatio = window.devicePixelRatio || 1;

        const width = Math.max(1, Math.round(rect.width * pixelRatio));

        const height = Math.max(1, Math.round(rect.height * pixelRatio));

        if (this.canvas.width !== width || this.canvas.height !== height) {
            this.canvas.width = width;
            this.canvas.height = height;
        }

        const ctx = this.context;

        ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

        ctx.clearRect(0, 0, rect.width, rect.height);

        // Fit the entire level into the available minimap area.
        const availableWidth = Math.max(1, rect.width - this.padding * 2);

        const availableHeight = Math.max(1, rect.height - this.padding * 2);

        const tileSize = Math.min(
            availableWidth / world.width,
            availableHeight / world.height,
        );

        const mapWidth = tileSize * world.width;
        const mapHeight = tileSize * world.height;

        const offsetX = (rect.width - mapWidth) / 2;
        const offsetY = (rect.height - mapHeight) / 2;

        const z = player.z ?? 0;

        // Draw explored terrain only.
        for (let y = 0; y < world.height; y++) {
            for (let x = 0; x < world.width; x++) {
                const key = `${x},${y},${z}`;

                const visible = visibleTiles.has(key);
                const explored = exploredTiles.has(key);

                if (!visible && !explored) {
                    continue;
                }

                const terrainId =
                    typeof world.getTerrain === "function"
                        ? world.getTerrain(x, y, z)
                        : world.getTile(x, y, z)?.terrainId;

                if (!terrainId) {
                    continue;
                }

                ctx.fillStyle = getTerrainRenderColor(terrainId, visible);

                ctx.fillRect(
                    offsetX + x * tileSize,
                    offsetY + y * tileSize,
                    Math.max(1, tileSize + 0.2),
                    Math.max(1, tileSize + 0.2),
                );
            }
        }

        // Draw the main camera's viewport.
        if (viewport) {
            // Clip the viewport to the actual dungeon boundaries.
            const left = Math.max(0, viewport.x);
            const top = Math.max(0, viewport.y);

            const right = Math.min(world.width, viewport.x + viewport.width);

            const bottom = Math.min(world.height, viewport.y + viewport.height);

            const viewportWidth = right - left;
            const viewportHeight = bottom - top;

            if (viewportWidth > 0 && viewportHeight > 0) {
                const rectangleX = offsetX + left * tileSize;
                const rectangleY = offsetY + top * tileSize;
                const rectangleWidth = viewportWidth * tileSize;
                const rectangleHeight = viewportHeight * tileSize;

                // Subtle transparent fill.
                ctx.fillStyle = "rgba(210, 230, 255, 0.12)";

                ctx.fillRect(
                    rectangleX,
                    rectangleY,
                    rectangleWidth,
                    rectangleHeight,
                );

                // Dark outline underneath the brighter border.
                ctx.lineWidth = 3;
                ctx.strokeStyle = "rgba(0, 0, 0, 0.85)";

                ctx.strokeRect(
                    rectangleX,
                    rectangleY,
                    rectangleWidth,
                    rectangleHeight,
                );

                // Clearly perceptible viewport boundary.
                ctx.lineWidth = 1.5;
                ctx.strokeStyle = "rgba(235, 245, 255, 0.95)";

                ctx.strokeRect(
                    rectangleX,
                    rectangleY,
                    rectangleWidth,
                    rectangleHeight,
                );
            }
        }

        // Draw the player as a distinct marker.
        const playerX = offsetX + (player.x + 0.5) * tileSize;
        const playerY = offsetY + (player.y + 0.5) * tileSize;

        const markerRadius = Math.max(2, Math.min(4, tileSize * 0.8));

        ctx.beginPath();
        ctx.arc(playerX, playerY, markerRadius, 0, Math.PI * 2);

        ctx.fillStyle = "#ffffff";
        ctx.fill();

        ctx.lineWidth = 1;
        ctx.strokeStyle = "#080808";
        ctx.stroke();
    }
}
