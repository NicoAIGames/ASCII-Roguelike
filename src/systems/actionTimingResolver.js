export class ActionTimingResolver {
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

    validateTimeValue(value, name) {
        if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
            throw new RangeError(
                `${name} must be a non-negative finite number.`,
            );
        }
    }
}
