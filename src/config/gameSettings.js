import { KeybindingManager } from "./keybindings.js";

/**
 * Holds user-configurable game preferences (language, keybindings, display).
 */
export class GameSettings {
    /**
     * Creates a settings instance with defaults for unspecified options.
     *
     * @param {Object} [options={}] - Initial preference values.
     * @param {string} [options.locale="en"] - Active UI/log locale code.
     * @param {KeybindingManager|Object} [options.keybindings={}] - Manager or override map.
     * @param {number} [options.hudTransparency=0.38] - Overlay HUD opacity in [0, 1].
     * @param {number} [options.brightness=2] - Display brightness level.
     */
    constructor({
        locale = "en",
        keybindings = {},
        hudTransparency = 0.38,
        brightness = 2,
    } = {}) {
        this.locale = locale;
        this.keybindings =
            keybindings instanceof KeybindingManager
                ? keybindings
                : new KeybindingManager(keybindings);
        this.hudTransparency = hudTransparency;
        this.brightness = brightness;
    }

    /**
     * Serializes preferences into a plain JSON-friendly object.
     *
     * @returns {{locale: string, keybindings: Object, hudTransparency: number, brightness: number}}
     */
    toJSON() {
        return {
            locale: this.locale,
            keybindings: this.keybindings.getBindings(),
            hudTransparency: this.hudTransparency,
            brightness: this.brightness,
        };
    }
}
