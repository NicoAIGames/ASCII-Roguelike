import { Process } from "./process.js";

export class ProcessManager {
    constructor() {
        this.processes = new Map();
        this.nextId = 1;
    }

    getTargetKey(target) {
        if (target.type === "entity") {
            return `entity:${target.id}`;
        }

        if (target.type === "tile") {
            return `tile:${target.x},${target.y},${target.z}`;
        }

        throw new Error("Unsupported process target.");
    }

    addProcess(process) {
        if (!(process instanceof Process)) {
            throw new TypeError("Expected a Process instance.");
        }

        if (!process.active) {
            throw new Error("Cannot add an inactive process.");
        }

        if (process.stackingMode === "merge") {
            const targetKey = this.getTargetKey(process.target);

            const existing = this.getAllProcesses().find(
                (candidate) =>
                    candidate.type === process.type &&
                    candidate.stackingMode === "merge" &&
                    this.getTargetKey(candidate.target) === targetKey,
            );

            if (existing) {
                existing.mergeWith(process);
                return existing;
            }
        }

        if (process.id !== null) {
            throw new Error("Process has already been registered.");
        }

        process.id = this.nextId++;
        this.processes.set(process.id, process);

        return process;
    }

    getProcess(id) {
        return this.processes.get(id);
    }

    getAllProcesses() {
        return [...this.processes.values()];
    }

    getProcessesByType(type) {
        return this.getAllProcesses().filter(
            (process) => process.type === type,
        );
    }

    getProcessesForTarget(target) {
        const targetKey = this.getTargetKey(target);

        return this.getAllProcesses().filter(
            (process) => this.getTargetKey(process.target) === targetKey,
        );
    }

    getDueProcesses(worldTime) {
        if (
            typeof worldTime !== "number" ||
            !Number.isFinite(worldTime) ||
            worldTime < 0
        ) {
            throw new RangeError("worldTime must be non-negative.");
        }

        return this.getAllProcesses()
            .filter((process) => process.isDue(worldTime))
            .sort((a, b) => a.nextUpdateTime - b.nextUpdateTime || a.id - b.id);
    }

    removeProcess(id) {
        const process = this.processes.get(id);

        if (!process) {
            return false;
        }

        process.deactivate();
        this.processes.delete(id);

        return true;
    }

    removeExpiredProcesses(worldTime) {
        let removed = 0;

        for (const process of this.getAllProcesses()) {
            if (process.isExpired(worldTime)) {
                this.removeProcess(process.id);
                removed++;
            }
        }

        return removed;
    }

    removeProcessesForTarget(target) {
        const processes = this.getProcessesForTarget(target);

        for (const process of processes) {
            this.removeProcess(process.id);
        }

        return processes.length;
    }

    clear() {
        for (const process of this.processes.values()) {
            process.deactivate();
        }

        this.processes.clear();
    }
}
