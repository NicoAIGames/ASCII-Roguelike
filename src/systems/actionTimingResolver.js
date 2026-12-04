import { ActionPointComponent } from "../components/actionPointComponent.js";

/**
 * Translates an entity's effective speed, maximum AP, and an action's AP cost/delay
 * into world-time durations (execution, recovery, and total elapsed time).
 */
export class ActionTimingResolver {
    /**
     * @param {import("./statResolver.js").StatResolver} statResolver - Resolver used to query effective `speed` and `maximumAP`.
     * @param {number} [baseInterval=10] - Baseline world-time units for a standard 100% maxAP action at speed 1.
     * @param {Object} [options={}]
     * @param {boolean} [options.integerTicks=false] - Round intervals to whole integer ticks when true.
     */
    constructor(statResolver, baseInterval = 10, { integerTicks = false } = {}) {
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
        this.integerTicks = Boolean(integerTicks);
    }

    /**
     * Resolves timing breakdown for `entity` performing an action described by `actionResult`.
     *
     * AP cost acts as a percentage of `maximumAP`: e.g. `50` AP out of `100` maxAP
     * recovers in half a normal interval, while `150` AP takes 1.5 normal intervals.
     *
     * @param {object} entity - Actor entity with a speed stat (and optional ActionPointComponent).
     * @param {object} actionResult - Action outcome containing `actionCost` and optional `executionDelay`.
     * @returns {{speed: number, maximumAP: number, normalInterval: number, executionTime: number, recoveryTime: number, totalElapsedTime: number}}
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

        const maximumAP = entity.getComponent(ActionPointComponent)
            ? this.statResolver.getEffectiveStat(entity, "maximumAP")
            : 100;

        if (
            typeof maximumAP !== "number" ||
            !Number.isFinite(maximumAP) ||
            maximumAP <= 0
        ) {
            throw new RangeError(
                "Effective maximumAP must be a positive finite number.",
            );
        }

        const rawInterval = this.baseInterval / speed;
        const normalInterval = this.integerTicks
            ? Math.max(1, Math.round(rawInterval))
            : rawInterval;

        const rawExecution = executionDelay * normalInterval;
        const executionTime = this.integerTicks
            ? executionDelay === 0
                ? 0
                : Math.max(1, Math.round(rawExecution))
            : rawExecution;

        const rawRecovery = (actionCost / maximumAP) * normalInterval;
        const recoveryTime = this.integerTicks
            ? actionCost === 0
                ? 0
                : Math.max(1, Math.round(rawRecovery))
            : rawRecovery;

        const totalElapsedTime = executionTime + recoveryTime;

        return {
            speed,
            maximumAP,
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
