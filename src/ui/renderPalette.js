export const TERRAIN_COLORS = Object.freeze({
    wall: Object.freeze({
        visible: "#888888",
        explored: "#393939",
    }),
    floor: Object.freeze({
        visible: "#bbbbbb",
        explored: "#494949",
    }),
    door: Object.freeze({
        visible: "#d6a64b",
        explored: "#66532e",
    }),
    open_door: Object.freeze({
        visible: "#a88a55",
        explored: "#55472f",
    }),
    stairs_up: Object.freeze({
        visible: "#75baff",
        explored: "#40536a",
    }),
    stairs_down: Object.freeze({
        visible: "#75baff",
        explored: "#40536a",
    }),
});

export const DEFAULT_TERRAIN_COLOR = Object.freeze({
    visible: "#bbbbbb",
    explored: "#494949",
});

export const PLAYER_COLOR = "#ffffff";
export const DEFAULT_ENEMY_COLOR = "#e05a47";

/**
 * Resolves the render color for a terrain ID in visible or explored state.
 */
export function getTerrainRenderColor(terrainId, isVisible = true) {
    const palette = TERRAIN_COLORS[terrainId] ?? DEFAULT_TERRAIN_COLOR;
    return isVisible ? palette.visible : palette.explored;
}
