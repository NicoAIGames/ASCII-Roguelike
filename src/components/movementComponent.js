import { Component } from "../ecs/component.js";

export class MovementComponent extends Component {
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

    canUseMode(mode) {
        return this.modes.includes(mode);
    }

    setMode(mode) {
        if (!this.canUseMode(mode)) {
            return false;
        }

        this.currentMode = mode;
        return true;
    }
}
