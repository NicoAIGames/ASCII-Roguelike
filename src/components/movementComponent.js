import { Component } from "../ecs/component.js";

/**
 * Tracks which locomotion modes an entity supports (e.g. `"walk"`, `"fly"`)
 * and which mode is currently active.
 */
export class MovementComponent extends Component {
    /**
     * Creates a movement component.
     *
     * @param {Object} [options={}] - Movement configuration.
     * @param {string[]} [options.modes=["walk"]] - Unique, non-empty list of supported movement mode names.
     * @param {string} [options.currentMode] - Active mode (must exist in `modes`; defaults to `modes[0]`).
     */
    constructor({ modes = ["walk"], currentMode = modes[0] } = {}) {
        super();

        if (!Array.isArray(modes) || modes.length === 0) {
            throw new TypeError("Movement modes must be a non-empty array.");
        }

        if (modes.some((mode) => typeof mode !== "string" || !mode.trim())) {
            throw new TypeError(
                "Movement modes must contain non-empty strings.",
            );
        }

        if (new Set(modes).size !== modes.length) {
            throw new Error("Movement modes cannot contain duplicates.");
        }

        if (!modes.includes(currentMode)) {
            throw new Error("Current movement mode must be an available mode.");
        }

        this.modes = [...modes];
        this.currentMode = currentMode;
    }

    /**
     * Checks whether the entity supports the given movement mode.
     *
     * @param {string} mode - Movement mode name.
     * @returns {boolean} True if `mode` is in `this.modes`.
     */
    canUseMode(mode) {
        return this.modes.includes(mode);
    }

    /**
     * Switches the active movement mode if supported by this entity.
     *
     * @param {string} mode - Target movement mode name.
     * @returns {boolean} True if the mode was valid and activated, false otherwise.
     */
    setMode(mode) {
        if (!this.canUseMode(mode)) {
            return false;
        }

        this.currentMode = mode;
        return true;
    }
}
