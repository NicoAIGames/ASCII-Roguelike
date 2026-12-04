/**
 * Computes the active UI platform profile (`desktop` vs `mobile`), screen
 * orientation (`portrait` vs `landscape`), and whether the screen has enough
 * space for full desktop-style HUD extras (top-right minimap and persistent log).
 *
 * @param {Object} [metrics]
 * @param {number} [metrics.width] - Viewport width in CSS pixels.
 * @param {number} [metrics.height] - Viewport height in CSS pixels.
 * @param {boolean} [metrics.hasCoarsePointer] - True when primary pointer is touch.
 * @param {number} [metrics.maxTouchPoints] - Reported touch points on device.
 * @returns {{ isMobile: boolean, orientation: "portrait" | "landscape", isLargeScreen: boolean }}
 */
export function computeViewportProfile({
    width = typeof window !== "undefined" ? window.innerWidth : 1280,
    height = typeof window !== "undefined" ? window.innerHeight : 720,
    hasCoarsePointer = typeof window !== "undefined" &&
        typeof window.matchMedia === "function"
        ? window.matchMedia("(pointer: coarse)").matches
        : false,
    maxTouchPoints = typeof navigator !== "undefined"
        ? (navigator.maxTouchPoints ?? 0)
        : 0,
} = {}) {
    const minSide = Math.min(width, height);
    const maxSide = Math.max(width, height);

    const isMobile =
        Boolean(hasCoarsePointer) || (maxTouchPoints > 0 && minSide <= 900);

    const orientation = height >= width ? "portrait" : "landscape";

    // Tablet-sized viewports (`>= 600` short side and `>= 820` long side) have
    // enough space around the dungeon to keep persistent logs and a top-right minimap.
    const isLargeScreen = !isMobile || (minSide >= 600 && maxSide >= 820);

    return {
        isMobile,
        orientation,
        isLargeScreen,
    };
}
