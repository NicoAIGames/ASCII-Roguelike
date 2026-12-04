/**
 * Authoritative discrete integer tick clock for the simulation.
 * Kept serializable so future save/load and time-rewind snapshots can capture
 * and restore exact world timestamps.
 */
export class SimulationClock {
    /**
     * @param {number} [initialTime=0] - Starting non-negative integer tick.
     */
    constructor(initialTime = 0) {
        this.validateTick(initialTime, "initialTime");
        this.worldTime = initialTime;
    }

    /** Validates that `value` is a non-negative safe integer tick. */
    validateTick(value, name = "tick") {
        if (!Number.isSafeInteger(value) || value < 0) {
            throw new RangeError(`${name} must be a non-negative safe integer.`);
        }
    }

    /**
     * Advances the clock forward to `targetTime` and returns the elapsed ticks.
     *
     * @param {number} targetTime - Target integer tick (`>= worldTime`).
     * @returns {number} Elapsed ticks.
     */
    advanceTo(targetTime) {
        this.validateTick(targetTime, "targetTime");

        if (targetTime < this.worldTime) {
            throw new RangeError(
                `Cannot advance clock backward from ${this.worldTime} to ${targetTime}.`,
            );
        }

        const elapsed = targetTime - this.worldTime;
        this.worldTime = targetTime;
        return elapsed;
    }

    /**
     * Advances the clock forward by `ticks` and returns the new `worldTime`.
     *
     * @param {number} ticks - Non-negative integer tick delta.
     * @returns {number} Updated `worldTime`.
     */
    advanceBy(ticks) {
        this.validateTick(ticks, "ticks");
        const nextTime = this.worldTime + ticks;
        this.validateTick(nextTime, "worldTime");
        this.worldTime = nextTime;
        return this.worldTime;
    }

    /**
     * Directly sets `worldTime` (intended for snapshot restoration / time rewind).
     *
     * @param {number} time - Non-negative safe integer tick.
     */
    setTime(time) {
        this.validateTick(time, "time");
        this.worldTime = time;
    }

    /** Serializes the clock state into a plain object. */
    toJSON() {
        return { worldTime: this.worldTime };
    }

    /** Reconstructs a `SimulationClock` from serialized JSON data. */
    static fromJSON(data) {
        return new SimulationClock(data?.worldTime ?? 0);
    }
}
