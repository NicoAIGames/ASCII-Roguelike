import { KeybindingManager } from "./keybindings.js";

/**
 * Holds user-configurable game preferences (language, keybindings, display).
 */
export class GameSettings {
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

    toJSON() {
        return {
            locale: this.locale,
            keybindings: this.keybindings.getBindings(),
            hudTransparency: this.hudTransparency,
            brightness: this.brightness,
        };
    }
}
