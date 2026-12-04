/**
 * Translates an entity's effective speed and an action's AP cost/delay into
 * continuous world-time durations (execution, recovery, and total elapsed time).
 */
export class ActionTimingResolver {
    /**
     * @param {import("./statResolver.js").StatResolver} statResolver - Resolver used to query effective `speed`.
     * @param {number} [baseInterval=10] - Baseline world-time units for a standard 100-cost action at speed 1.
     */
    constructor(statResolver, baseInterval = 10) {
        if (
            !statResolver ||
            typeof statResolver.getEffectiveStat !== "function"
        ) {
            throw new TypeError("A valid StatResolver is required.");
        }

        if (
            typeof baseInterval !== "number" ||
            !Number.isFinite(baseInterval) ||
            baseInterval <= 0
        ) {
            throw new RangeError(
                "Base interval must be a positive finite number.",
            );
        }

        this.statResolver = statResolver;
        this.baseInterval = baseInterval;
    }

    /**
     * Resolves timing breakdown for `entity` performing an action described by `actionResult`.
     *
     * @param {object} entity - Actor entity with a speed stat.
     * @param {object} actionResult - Action outcome containing `actionCost` and optional `executionDelay`.
     * @returns {{speed: number, normalInterval: number, executionTime: number, recoveryTime: number, totalElapsedTime: number}}
     */
    resolve(entity, actionResult) {
        if (!entity || typeof entity.getComponent !== "function") {
            throw new TypeError("A valid entity is required.");
        }

        if (!actionResult || typeof actionResult !== "object") {
            throw new TypeError("A valid action result is required.");
        }

        const { actionCost, executionDelay = 0 } = actionResult;

        this.validateTimeValue(actionCost, "Action cost");
        this.validateTimeValue(executionDelay, "Execution delay");

        const speed = this.statResolver.getEffectiveStat(entity, "speed");

        if (
            typeof speed !== "number" ||
            !Number.isFinite(speed) ||
            speed <= 0
        ) {
            throw new RangeError(
                "Effective speed must be a positive finite number.",
            );
        }

        // Standard 100-AP action duration scales inversely with effective speed.
        const normalInterval = this.baseInterval / speed;
        const executionTime = executionDelay * normalInterval;
        const recoveryTime = (actionCost / 100) * normalInterval;
        const totalElapsedTime = executionTime + recoveryTime;

        return {
            speed,
            normalInterval,
            executionTime,
            recoveryTime,
            totalElapsedTime,
        };
    }

    /**
     * Validates that a timing input is a non-negative finite number.
     *
     * @param {*} value - Value to validate.
     * @param {string} name - Label used in error messages.
     */
    validateTimeValue(value, name) {
        if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
            throw new RangeError(
                `${name} must be a non-negative finite number.`,
            );
        }
    }
}
