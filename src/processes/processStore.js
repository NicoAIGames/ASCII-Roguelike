import {
    requireNonEmptyString,
    requireNonNegative,
    requirePositive,
} from "../components/validation.js";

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

    getProcesses(type = null) {
        const processes =
            type === null
                ? this.processes
                : this.processes.filter((process) => process.type === type);

        return clone(processes);
    }

    getProcess(id) {
        const process = this.processes.find((item) => item.id === id);
        return process ? clone(process) : null;
    }

    getProcessRef(id) {
        return this.processes.find((item) => item.id === id) ?? null;
    }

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

    removeProcess(id) {
        const index = this.processes.findIndex((item) => item.id === id);

        if (index === -1) return false;

        this.processes.splice(index, 1);
        return true;
    }

    clearProcesses(type = null) {
        if (type === null) {
            this.processes = [];
            return;
        }

        this.processes = this.processes.filter(
            (process) => process.type !== type,
        );
    }

    get isEmpty() {
        return this.processes.length === 0;
    }
}
