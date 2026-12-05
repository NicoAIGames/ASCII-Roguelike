import { KeybindingManager } from "./keybindings.js";

export const TICK_WAVE_MODES = Object.freeze(["adaptive", "instant"]);

/**
 * Holds user-configurable game preferences (language, keybindings, display,
 * and world-time wave playback speed settings).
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
     * @param {"adaptive"|"instant"} [options.tickWaveMode="adaptive"] - Between-turn time playback mode.
     * @param {number} [options.fastTicksPerSecond=500] - Wave speed when alone/exploring.
     * @param {number} [options.slowTicksPerSecond=300] - Wave speed when enemies act or windup is active.
     * @param {number} [options.maxPlayerTurnsPerSecond=5] - Maximum player turns allowed per real second.
     */
    constructor({
        locale = "en",
        keybindings = {},
        hudTransparency = 0.38,
        brightness = 2,
        tickWaveMode = "adaptive",
        fastTicksPerSecond = 500,
        slowTicksPerSecond = 300,
        maxPlayerTurnsPerSecond = 5,
    } = {}) {
        if (!TICK_WAVE_MODES.includes(tickWaveMode)) {
            throw new TypeError(`Invalid tickWaveMode: ${tickWaveMode}`);
        }

        this.locale = locale;
        this.keybindings =
            keybindings instanceof KeybindingManager
                ? keybindings
                : new KeybindingManager(keybindings);
        this.hudTransparency = hudTransparency;
        this.brightness = brightness;
        this.tickWaveMode = tickWaveMode;
        this.fastTicksPerSecond = fastTicksPerSecond;
        this.slowTicksPerSecond = slowTicksPerSecond;
        this.maxPlayerTurnsPerSecond = maxPlayerTurnsPerSecond;
    }

    /**
     * Serializes preferences into a plain JSON-friendly object.
     */
    toJSON() {
        return {
            locale: this.locale,
            keybindings: this.keybindings.getBindings(),
            hudTransparency: this.hudTransparency,
            brightness: this.brightness,
            tickWaveMode: this.tickWaveMode,
            fastTicksPerSecond: this.fastTicksPerSecond,
            slowTicksPerSecond: this.slowTicksPerSecond,
            maxPlayerTurnsPerSecond: this.maxPlayerTurnsPerSecond,
        };
    }
}
