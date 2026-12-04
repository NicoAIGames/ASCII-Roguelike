export class Process {
    constructor({
        type,
        target,
        source = null,
        startTime = 0,
        updateInterval,
        duration = null,
        stackingMode = "independent",
    }) {
        if (new.target === Process) {
            throw new Error("Process is an abstract base class.");
        }

        if (typeof type !== "string" || type.trim() === "") {
            throw new TypeError("Process type must be a non-empty string.");
        }

        this.validateTarget(target);

        if (source !== null && typeof source !== "object") {
            throw new TypeError("Process source must be an object or null.");
        }

        this.requireNonNegative(startTime, "startTime");
        this.requirePositive(updateInterval, "updateInterval");

        if (duration !== null) {
            this.requireNonNegative(duration, "duration");
        }

        if (!["independent", "merge"].includes(stackingMode)) {
            throw new TypeError("Invalid process stacking mode.");
        }

        this.id = null;
        this.type = type;
        this.target = structuredClone(target);
        this.source = source === null ? null : structuredClone(source);

        this.startTime = startTime;
        this.updateInterval = updateInterval;
        this.nextUpdateTime = startTime + updateInterval;

        this.duration = duration;
        this.expiresAt = duration === null ? null : startTime + duration;

        this.stackingMode = stackingMode;
        this.active = true;
    }

    validateTarget(target) {
        if (!target || typeof target !== "object") {
            throw new TypeError("A process target is required.");
        }

        if (target.type === "entity") {
            if (!Number.isInteger(target.id) || target.id <= 0) {
                throw new TypeError(
                    "Entity targets require a positive integer ID.",
                );
            }

            return;
        }

        if (target.type === "tile") {
            for (const coordinate of ["x", "y", "z"]) {
                if (!Number.isInteger(target[coordinate])) {
                    throw new TypeError(
                        `Tile target ${coordinate} must be an integer.`,
                    );
                }
            }

            return;
        }

        throw new TypeError("Unsupported process target type.");
    }

    requireNonNegative(value, name) {
        if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
            throw new RangeError(
                `${name} must be a non-negative finite number.`,
            );
        }
    }

    requirePositive(value, name) {
        if (
            typeof value !== "number" ||
            !Number.isFinite(value) ||
            value <= 0
        ) {
            throw new RangeError(`${name} must be a positive finite number.`);
        }
    }

    isExpired(worldTime) {
        return this.expiresAt !== null && worldTime >= this.expiresAt;
    }

    isDue(worldTime) {
        return (
            this.active &&
            !this.isExpired(worldTime) &&
            this.nextUpdateTime <= worldTime
        );
    }

    scheduleNextUpdate() {
        this.nextUpdateTime += this.updateInterval;
    }

    advance(context) {
        throw new Error(`${this.constructor.name} must implement advance().`);
    }

    mergeWith(otherProcess) {
        throw new Error(`${this.constructor.name} does not support merging.`);
    }

    deactivate() {
        this.active = false;
    }
}
