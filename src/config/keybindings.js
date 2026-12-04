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
        close_menu: Object.freeze(["Escape"]),
        cancel: Object.freeze(["Escape"]),
    }),
    dev: Object.freeze({
        toggle_reveal_map: Object.freeze(["F3"]),
        toggle_invulnerable: Object.freeze(["F4"]),
        teleport_nearest_stairs: Object.freeze(["F6"]),
    }),
});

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
    constructor(overrides = {}) {
        this.bindings = cloneBindings(DEFAULT_KEYBINDINGS);
        this.applyOverrides(overrides);
    }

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

        this.bindings[context][action] = [...new Set(keys)];
    }

    getKeys(context, action) {
        const keys = this.bindings[context]?.[action];
        return keys ? [...keys] : [];
    }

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

    getDeltaForKey(context, key) {
        const action = this.getActionForKey(context, key);
        if (!action) return null;
        const delta = ACTION_DELTAS[action];
        return delta ? [...delta] : null;
    }

    getBindings() {
        return cloneBindings(this.bindings);
    }

    reset() {
        this.bindings = cloneBindings(DEFAULT_KEYBINDINGS);
    }
}
