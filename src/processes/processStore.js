import {
    requireNonEmptyString,
    requireNonNegative,
    requirePositive,
} from "../components/validation.js";

/**
 * Supported strategies for combining a newly added process with an existing
 * active process of the same type and stacking mode.
 */
export const PROCESS_STACKING_MODES = Object.freeze([
    "independent",
    "intensity",
    "duration",
    "strongest",
    "refresh",
]);

function clone(value) {
    return structuredClone(value);
}

function mergeDuration(current, incoming) {
    // null means the process has no time-based expiration.
    if (current === null || incoming === null) return null;
    return Math.max(current, incoming);
}

/**
 * Shared serializable store for ongoing processes on an entity or map tile.
 */
export class ProcessStore {
    constructor() {
        this.processes = [];
        this.nextProcessId = 1;
    }

    /**
     * Adds a process instance or merges it into an existing matching process
     * according to `stackingMode`. Returns a deep clone to prevent external mutation.
     *
     * @param {object} options - Process configuration.
     * @param {string} options.type - Process type identifier.
     * @param {string} [options.stackingMode="independent"] - How duplicates combine.
     * @param {number} [options.intensity=1] - Non-negative process strength.
     * @param {number|null} [options.duration=null] - Remaining duration, or null for indefinite.
     * @param {*|null} [options.source=null] - Optional attribution metadata.
     * @param {object} [options.parameters={}] - Process-specific parameter bag.
     * @param {number|null} [options.updateInterval=null] - Override tick interval.
     * @param {number|null} [options.nextUpdateTime=null] - Scheduled worldTime for next tick.
     * @returns {object} Cloned copy of the resulting stored process.
     */
    addProcess({
        type,
        stackingMode = "independent",
        intensity = 1,
        duration = null,
        source = null,
        parameters = {},
        updateInterval = null,
        nextUpdateTime = null,
    }) {
        requireNonEmptyString(type, "process.type");

        if (!PROCESS_STACKING_MODES.includes(stackingMode)) {
            throw new TypeError(
                `Invalid process stacking mode: ${stackingMode}`,
            );
        }

        requireNonNegative(intensity, "process.intensity");

        if (duration !== null) {
            requireNonNegative(duration, "process.duration");
        }

        if (updateInterval !== null) {
            requirePositive(updateInterval, "process.updateInterval");
        }

        if (nextUpdateTime !== null) {
            requireNonNegative(nextUpdateTime, "process.nextUpdateTime");
        }

        if (
            parameters === null ||
            typeof parameters !== "object" ||
            Array.isArray(parameters)
        ) {
            throw new TypeError("Process parameters must be an object.");
        }

        const incoming = {
            id: `process-${this.nextProcessId++}`,
            type,
            stackingMode,
            intensity,
            duration,
            sources: source === null ? [] : [clone(source)],
            parameters: clone(parameters),
            updateInterval,
            nextUpdateTime,
        };

        const existing = this.processes.filter(
            (process) =>
                process.type === type && process.stackingMode === stackingMode,
        );

        if (stackingMode === "independent" || existing.length === 0) {
            this.processes.push(incoming);
            return clone(incoming);
        }

        // Stackable modes merge into the first matching process entry.
        const current = existing[0];

        switch (stackingMode) {
            case "intensity":
                current.intensity += intensity;
                current.duration = mergeDuration(current.duration, duration);
                current.sources.push(...incoming.sources);
                break;

            case "duration":
                if (current.duration === null || duration === null) {
                    current.duration = null;
                } else {
                    current.duration += duration;
                }
                current.sources.push(...incoming.sources);
                break;

            case "strongest":
                if (intensity > current.intensity) {
                    current.intensity = intensity;
                    current.parameters = incoming.parameters;
                    current.sources = incoming.sources;
                }
                current.duration = mergeDuration(current.duration, duration);
                break;

            case "refresh":
                current.intensity = Math.max(current.intensity, intensity);
                current.duration = mergeDuration(current.duration, duration);
                current.sources.push(...incoming.sources);
                break;
        }

        return clone(current);
    }

    /**
     * Returns cloned copies of active processes, optionally filtered by `type`.
     *
     * @param {string|null} [type=null] - Optional process type filter.
     * @returns {Array<object>} Cloned process objects.
     */
    getProcesses(type = null) {
        const processes =
            type === null
                ? this.processes
                : this.processes.filter((process) => process.type === type);

        return clone(processes);
    }

    /**
     * Returns a cloned copy of a single process by ID, or null if not found.
     *
     * @param {string} id - Process ID.
     * @returns {object|null} Cloned process or null.
     */
    getProcess(id) {
        const process = this.processes.find((item) => item.id === id);
        return process ? clone(process) : null;
    }

    /**
     * Returns the internal mutable reference for a process ID, or null if not found.
     * Intended for internal callers that need direct access without cloning overhead.
     *
     * @param {string} id - Process ID.
     * @returns {object|null} Live process record or null.
     */
    getProcessRef(id) {
        return this.processes.find((item) => item.id === id) ?? null;
    }

    /**
     * Validates and applies partial updates to a stored process by ID.
     *
     * @param {string} id - Process ID.
     * @param {object} changes - Fields to update (`intensity`, `duration`, `parameters`, `updateInterval`, `nextUpdateTime`).
     * @returns {boolean} True if the process existed and was updated.
     */
    updateProcess(id, changes) {
        const process = this.processes.find((item) => item.id === id);

        if (!process) return false;

        if (changes.intensity !== undefined) {
            requireNonNegative(changes.intensity, "intensity");
            process.intensity = changes.intensity;
        }

        if (changes.duration !== undefined) {
            if (changes.duration !== null) {
                requireNonNegative(changes.duration, "duration");
            }
            process.duration = changes.duration;
        }

        if (changes.parameters !== undefined) {
            if (
                changes.parameters === null ||
                typeof changes.parameters !== "object" ||
                Array.isArray(changes.parameters)
            ) {
                throw new TypeError("Process parameters must be an object.");
            }
            process.parameters = clone(changes.parameters);
        }

        if (changes.updateInterval !== undefined) {
            if (changes.updateInterval !== null) {
                requirePositive(changes.updateInterval, "updateInterval");
            }
            process.updateInterval = changes.updateInterval;
        }

        if (changes.nextUpdateTime !== undefined) {
            if (changes.nextUpdateTime !== null) {
                requireNonNegative(changes.nextUpdateTime, "nextUpdateTime");
            }
            process.nextUpdateTime = changes.nextUpdateTime;
        }

        return true;
    }

    /**
     * Removes a single process by ID.
     *
     * @param {string} id - Process ID.
     * @returns {boolean} True if removed.
     */
    removeProcess(id) {
        const index = this.processes.findIndex((item) => item.id === id);

        if (index === -1) return false;

        this.processes.splice(index, 1);
        return true;
    }

    /**
     * Removes all processes, or only those matching `type` when provided.
     *
     * @param {string|null} [type=null] - Optional process type filter.
     */
    clearProcesses(type = null) {
        if (type === null) {
            this.processes = [];
            return;
        }

        this.processes = this.processes.filter(
            (process) => process.type !== type,
        );
    }

    /**
     * Whether the store currently holds zero processes.
     *
     * @returns {boolean}
     */
    get isEmpty() {
        return this.processes.length === 0;
    }
}
