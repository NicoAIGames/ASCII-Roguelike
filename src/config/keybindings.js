/**
 * Grid coordinate deltas `[dx, dy]` for movement and directional actions.
 * Uses screen/dungeon coordinates where +x is east and +y is south.
 */
export const ACTION_DELTAS = Object.freeze({
    move_up: Object.freeze([0, -1]),
    move_down: Object.freeze([0, 1]),
    move_left: Object.freeze([-1, 0]),
    move_right: Object.freeze([1, 0]),

    north: Object.freeze([0, -1]),
    south: Object.freeze([0, 1]),
    west: Object.freeze([-1, 0]),
    east: Object.freeze([1, 0]),
    northwest: Object.freeze([-1, -1]),
    northeast: Object.freeze([1, -1]),
    southwest: Object.freeze([-1, 1]),
    southeast: Object.freeze([1, 1]),
});

/**
 * Immutable default keybindings grouped by input context (`KeyboardEvent.key` values).
 */
export const DEFAULT_KEYBINDINGS = Object.freeze({
    movement: Object.freeze({
        move_up: Object.freeze(["w", "ArrowUp"]),
        move_down: Object.freeze(["s", "ArrowDown"]),
        move_left: Object.freeze(["a", "ArrowLeft"]),
        move_right: Object.freeze(["d", "ArrowRight"]),
    }),
    actions: Object.freeze({
        open_door: Object.freeze(["o"]),
        close_door: Object.freeze(["c"]),
        descend_stairs: Object.freeze([">"]),
        ascend_stairs: Object.freeze(["<"]),
        pickup_item: Object.freeze(["p", "P"]),
        wait: Object.freeze(["Numpad5"]),
    }),
    directions: Object.freeze({
        north: Object.freeze(["ArrowUp", "8", "Numpad8"]),
        south: Object.freeze(["ArrowDown", "2", "Numpad2"]),
        west: Object.freeze(["ArrowLeft", "4", "Numpad4"]),
        east: Object.freeze(["ArrowRight", "6", "Numpad6"]),
        northwest: Object.freeze(["7", "Numpad7", "Home"]),
        northeast: Object.freeze(["9", "Numpad9", "PageUp"]),
        southwest: Object.freeze(["1", "Numpad1", "End"]),
        southeast: Object.freeze(["3", "Numpad3", "PageDown"]),
    }),
    doorPopup: Object.freeze({
        open: Object.freeze(["o"]),
        kick: Object.freeze(["k"]),
        cancel: Object.freeze(["Escape"]),
    }),
    ui: Object.freeze({
        open_settings: Object.freeze(["F1"]),
        open_action_log: Object.freeze(["L"]),
        open_level_up: Object.freeze(["u", "U"]),
        open_inventory: Object.freeze(["i", "I"]),
        open_equipment: Object.freeze(["e", "E"]),
        close_menu: Object.freeze(["Escape"]),
        cancel: Object.freeze(["Escape"]),
    }),
    dev: Object.freeze({
        toggle_reveal_map: Object.freeze(["F3"]),
        toggle_invulnerable: Object.freeze(["F4"]),
        teleport_nearest_stairs: Object.freeze(["F6"]),
    }),
});

/**
 * Deep-clones a `{ context: { action: string[] } }` keybinding table so caller
 * mutations cannot affect `DEFAULT_KEYBINDINGS` or internal manager state.
 *
 * @param {Object} bindings - Nested keybinding table to copy.
 * @returns {Object} Mutable deep clone of the bindings.
 */
function cloneBindings(bindings) {
    const copy = {};

    for (const [context, actions] of Object.entries(bindings)) {
        copy[context] = {};
        for (const [action, keys] of Object.entries(actions)) {
            copy[context][action] = [...keys];
        }
    }

    return copy;
}

/**
 * Stores and resolves customizable keybindings across input contexts.
 */
export class KeybindingManager {
    /**
     * Initializes bindings from `DEFAULT_KEYBINDINGS` and applies any overrides.
     *
     * @param {Object} [overrides={}] - Partial `{ context: { action: keys[] } }` overrides.
     */
    constructor(overrides = {}) {
        this.bindings = cloneBindings(DEFAULT_KEYBINDINGS);
        this.applyOverrides(overrides);
    }

    /**
     * Validates and applies a map of context/action key overrides.
     *
     * @param {Object} overrides - Nested `{ context: { action: keys[] } }` map.
     */
    applyOverrides(overrides) {
        if (!overrides || typeof overrides !== "object") {
            throw new TypeError("Keybinding overrides must be an object.");
        }

        for (const [context, actions] of Object.entries(overrides)) {
            if (!this.bindings[context]) {
                throw new RangeError(`Unknown keybinding context: ${context}`);
            }

            if (!actions || typeof actions !== "object") {
                throw new TypeError(
                    `Keybindings for ${context} must be an object.`,
                );
            }

            for (const [action, keys] of Object.entries(actions)) {
                this.setKeys(context, action, keys);
            }
        }
    }

    /**
     * Replaces the bound keys for a known context and action, deduplicating entries.
     *
     * @param {string} context - Input context name (e.g. `"movement"`, `"ui"`).
     * @param {string} action - Action identifier within the context.
     * @param {string[]} keys - Non-empty key strings to bind.
     */
    setKeys(context, action, keys) {
        if (!this.bindings[context] || !(action in this.bindings[context])) {
            throw new RangeError(
                `Unknown keybinding action: ${context}.${action}`,
            );
        }

        if (
            !Array.isArray(keys) ||
            keys.some((key) => typeof key !== "string" || key.length === 0)
        ) {
            throw new TypeError("Keys must be an array of non-empty strings.");
        }

        // Preserve binding order while removing duplicate key entries.
        this.bindings[context][action] = [...new Set(keys)];
    }

    /**
     * Returns a copy of the keys bound to a given context and action.
     *
     * @param {string} context - Input context name.
     * @param {string} action - Action identifier.
     * @returns {string[]} Bound key strings, or an empty array if unknown.
     */
    getKeys(context, action) {
        const keys = this.bindings[context]?.[action];
        return keys ? [...keys] : [];
    }

    /**
     * Resolves the first action in a context bound to the given key.
     *
     * @param {string} context - Input context name.
     * @param {string} key - Pressed key identifier.
     * @returns {string|null} Matching action name, or null if unbound.
     */
    getActionForKey(context, key) {
        const actions = this.bindings[context];
        if (!actions || typeof key !== "string") return null;

        for (const [action, keys] of Object.entries(actions)) {
            if (keys.includes(key)) {
                return action;
            }
        }

        return null;
    }

    /**
     * Resolves an action from a KeyboardEvent, checking both `event.key` and
     * `event.code` (so keys like `Numpad5` work regardless of NumLock state).
     *
     * @param {string} context - Input context name.
     * @param {{ key?: string, code?: string }} event - Keyboard event or key-like object.
     * @returns {string|null} Matching action name, or `null` if unbound.
     */
    getActionForEvent(context, event) {
        if (!event || typeof event !== "object") return null;

        return (
            this.getActionForKey(context, event.key) ??
            this.getActionForKey(context, event.code)
        );
    }

    /**
     * Resolves a `[dx, dy]` movement/direction delta for a key in the given context.
     *
     * @param {string} context - Input context name (typically `"movement"` or `"directions"`).
     * @param {string} key - Pressed key identifier.
     * @returns {number[]|null} Two-element `[dx, dy]` copy, or null if not a directional action.
     */
    getDeltaForKey(context, key) {
        const action = this.getActionForKey(context, key);
        if (!action) return null;
        const delta = ACTION_DELTAS[action];
        return delta ? [...delta] : null;
    }

    /**
     * Returns a deep copy of all current keybindings.
     *
     * @returns {Object} Cloned bindings grouped by context and action.
     */
    getBindings() {
        return cloneBindings(this.bindings);
    }

    /**
     * Restores all keybindings to `DEFAULT_KEYBINDINGS`.
     */
    reset() {
        this.bindings = cloneBindings(DEFAULT_KEYBINDINGS);
    }
}
