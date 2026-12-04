import { ProcessContainerComponent } from "../components/processContainerComponent.js";
import { ProcessDefinitionRegistry } from "../processes/processDefinitionRegistry.js";
import { ProcessStore } from "../processes/processStore.js";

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

function tileKey({ x, y, z }) {
    return `${x},${y},${z}`;
}

/**
 * Advances ongoing processes on both entities and map tiles over worldTime.
 */
export class ProcessSystem {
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

    getTileProcesses(target, type = null) {
        const coords = parseTileTarget(target);
        const entry = this.tileStores.get(tileKey(coords));
        return entry ? entry.store.getProcesses(type) : [];
    }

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

    advanceStore(store, targetPayload, worldTime, updatesCounter) {
        const processes = store.getProcesses();

        for (const initialProcess of processes) {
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
                if (updatesCounter.count >= 10000) {
                    throw new Error(
                        "Process update limit exceeded. Check scheduling intervals.",
                    );
                }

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
