import { ProcessContainerComponent } from "../components/processContainerComponent.js";
import { ProcessDefinitionRegistry } from "../processes/processDefinitionRegistry.js";
import { ProcessStore } from "../processes/processStore.js";

/**
 * Validates tile target coordinates and normalizes optional `z` to 0.
 */
function parseTileTarget(target) {
    if (!target || typeof target !== "object") {
        throw new TypeError("Tile coordinates must be an object.");
    }

    const { x, y, z = 0 } = target;

    for (const [name, value] of Object.entries({ x, y, z })) {
        if (!Number.isInteger(value)) {
            throw new TypeError(`Tile target ${name} must be an integer.`);
        }
    }

    return { x, y, z };
}

/**
 * Builds the lookup key for a tile's ProcessStore entry.
 */
function tileKey({ x, y, z }) {
    return `${x},${y},${z}`;
}

/**
 * Advances ongoing processes on both entities and map tiles over worldTime.
 */
export class ProcessSystem {
    /**
     * @param {object} entityManager - Entity manager supplying entities with ProcessContainerComponent.
     * @param {ProcessDefinitionRegistry} definitionRegistry - Registry of process definitions.
     * @param {import("./interactionResolver.js").InteractionResolver|null} [interactionResolver=null] - Optional resolver forwarded into process update contexts.
     */
    constructor(entityManager, definitionRegistry, interactionResolver = null) {
        if (
            !entityManager ||
            typeof entityManager.getAllEntities !== "function"
        ) {
            throw new TypeError("A valid entity manager is required.");
        }

        if (!(definitionRegistry instanceof ProcessDefinitionRegistry)) {
            throw new TypeError("A ProcessDefinitionRegistry is required.");
        }

        this.entityManager = entityManager;
        this.definitionRegistry = definitionRegistry;
        this.interactionResolver = interactionResolver;
        this.tileStores = new Map();
    }

    /**
     * Adds a process to the specified map tile, lazily creating a tile store
     * when needed.
     *
     * @param {{x: number, y: number, z?: number}} target - Tile coordinates.
     * @param {object} options - ProcessStore `addProcess` options.
     * @returns {object} Cloned process record.
     */
    addTileProcess(target, options) {
        const coords = parseTileTarget(target);
        const key = tileKey(coords);

        if (!this.tileStores.has(key)) {
            this.tileStores.set(key, {
                target: { type: "tile", ...coords },
                store: new ProcessStore(),
            });
        }

        return this.tileStores.get(key).store.addProcess(options);
    }

    /**
     * Returns cloned processes currently active on the specified tile.
     *
     * @param {{x: number, y: number, z?: number}} target - Tile coordinates.
     * @param {string|null} [type=null] - Optional process type filter.
     * @returns {Array<object>}
     */
    getTileProcesses(target, type = null) {
        const coords = parseTileTarget(target);
        const entry = this.tileStores.get(tileKey(coords));
        return entry ? entry.store.getProcesses(type) : [];
    }

    /**
     * Removes a single process from a tile store, pruning the store entry if empty.
     *
     * @param {{x: number, y: number, z?: number}} target - Tile coordinates.
     * @param {string} processId - Process ID to remove.
     * @returns {boolean} True if removed.
     */
    removeTileProcess(target, processId) {
        const coords = parseTileTarget(target);
        const key = tileKey(coords);
        const entry = this.tileStores.get(key);

        if (!entry) return false;

        const removed = entry.store.removeProcess(processId);
        if (entry.store.isEmpty) {
            this.tileStores.delete(key);
        }

        return removed;
    }

    /**
     * Clears all (or `type`-matching) processes on a tile, pruning empty stores.
     *
     * @param {{x: number, y: number, z?: number}} target - Tile coordinates.
     * @param {string|null} [type=null] - Optional process type filter.
     */
    clearTileProcesses(target, type = null) {
        const coords = parseTileTarget(target);
        const key = tileKey(coords);
        const entry = this.tileStores.get(key);

        if (!entry) return;

        entry.store.clearProcesses(type);
        if (entry.store.isEmpty) {
            this.tileStores.delete(key);
        }
    }

    /**
     * Steps every scheduled process in `store` up to `worldTime`, firing catch-up
     * ticks as needed while clamping elapsed durations and guarding against
     * runaway update loops.
     *
     * @param {ProcessStore} store - Process store to advance.
     * @param {object} targetPayload - Context describing the owning entity or tile.
     * @param {number} worldTime - Current simulation time.
     * @param {{count: number}} updatesCounter - Shared counter enforcing the per-update cap (10,000).
     */
    advanceStore(store, targetPayload, worldTime, updatesCounter) {
        const processes = store.getProcesses();

        for (const initialProcess of processes) {
            // Re-fetch live state because earlier ticks in the same update may have
            // modified or removed subsequent processes.
            let process = store.getProcess(initialProcess.id);
            if (!process) continue;

            const definition = this.definitionRegistry.get(process.type);
            if (!definition) {
                throw new Error(
                    `No process definition registered for: ${process.type}`,
                );
            }

            const interval =
                process.updateInterval ?? definition.updateInterval;

            if (process.duration === 0) {
                store.removeProcess(process.id);
                continue;
            }

            // Assign the first world-time trigger without executing immediately.
            if (process.nextUpdateTime === null) {
                const firstDelay =
                    process.duration === null
                        ? interval
                        : Math.min(interval, process.duration);

                store.updateProcess(process.id, {
                    updateInterval: interval,
                    nextUpdateTime: worldTime + firstDelay,
                });

                continue;
            }

            while (process.nextUpdateTime <= worldTime) {
                // Guard against misconfigured zero/tiny intervals spinning indefinitely.
                if (updatesCounter.count >= 10000) {
                    throw new Error(
                        "Process update limit exceeded. Check scheduling intervals.",
                    );
                }

                // Final tick of a finite-duration process only advances by remaining duration.
                const elapsedTime =
                    process.duration === null
                        ? interval
                        : Math.min(interval, process.duration);

                definition.update({
                    ...targetPayload,
                    process,
                    elapsedTime,
                    context: {
                        worldTime: process.nextUpdateTime,
                        interactionResolver: this.interactionResolver,
                    },
                });

                updatesCounter.count++;

                if (process.duration !== null) {
                    const remainingDuration = Math.max(
                        0,
                        process.duration - elapsedTime,
                    );

                    if (remainingDuration === 0) {
                        store.removeProcess(process.id);
                        break;
                    }

                    process.duration = remainingDuration;
                }

                const nextUpdateTime =
                    process.nextUpdateTime +
                    (process.duration === null
                        ? interval
                        : Math.min(interval, process.duration));

                store.updateProcess(process.id, {
                    duration: process.duration,
                    nextUpdateTime,
                });

                process = store.getProcess(process.id);
                if (!process) break;
            }
        }
    }

    /**
     * Advances all entity and tile process stores up to `worldTime` and returns
     * the total number of process update ticks executed.
     *
     * @param {{worldTime: number}} options
     * @returns {number} Total process update ticks executed during this step.
     */
    update({ worldTime }) {
        if (
            typeof worldTime !== "number" ||
            !Number.isFinite(worldTime) ||
            worldTime < 0
        ) {
            throw new RangeError(
                "worldTime must be a non-negative finite number.",
            );
        }

        const updatesCounter = { count: 0 };

        for (const entity of this.entityManager.getAllEntities()) {
            const container = entity.getComponent(ProcessContainerComponent);
            if (!container) continue;

            this.advanceStore(
                container.store,
                { entity, target: { type: "entity", id: entity.id } },
                worldTime,
                updatesCounter,
            );
        }

        // Iterate over a snapshot of entries so empty tile stores can be safely pruned.
        for (const [key, entry] of [...this.tileStores.entries()]) {
            this.advanceStore(
                entry.store,
                { entity: null, target: entry.target },
                worldTime,
                updatesCounter,
            );

            if (entry.store.isEmpty) {
                this.tileStores.delete(key);
            }
        }

        return updatesCounter.count;
    }
}
