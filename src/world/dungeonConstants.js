/** Canonical terrain identifiers used across dungeon generation and validation. */
export const DUNGEON_TERRAIN = Object.freeze({
    WALL: "wall",
    FLOOR: "floor",
    DOOR: "door",
    OPEN_DOOR: "open_door",
    STAIRS_UP: "stairs_up",
    STAIRS_DOWN: "stairs_down",
});

/** Default ASCII display glyphs mapped by terrain identifier. */
export const DUNGEON_GLYPHS = Object.freeze({
    wall: "#",
    floor: ".",
    door: "+",
    open_door: "'",
    stairs_up: "<",
    stairs_down: ">",
});
