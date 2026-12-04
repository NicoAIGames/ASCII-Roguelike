import { ProcessContainerComponent } from "../components/processContainerComponent.js";
import { ProcessDefinitionRegistry } from "../processes/processDefinitionRegistry.js";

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

        let updatesProcessed = 0;

        for (const entity of this.entityManager.getAllEntities()) {
            const container = entity.getComponent(ProcessContainerComponent);

            if (!container) continue;

            const processes = container.getProcesses();

            for (const initialProcess of processes) {
                let process = container.getProcess(initialProcess.id);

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
                    container.removeProcess(process.id);
                    continue;
                }

                // Schedule the first update if this process has not
                // yet been assigned an absolute world-time event.
                if (process.nextUpdateTime === null) {
                    const firstDelay =
                        process.duration === null
                            ? interval
                            : Math.min(interval, process.duration);

                    container.updateProcess(process.id, {
                        updateInterval: interval,
                        nextUpdateTime: worldTime + firstDelay,
                    });

                    continue;
                }

                // Catch up on every event that became due. This also
                // allows the system to handle a large time advance.
                while (process.nextUpdateTime <= worldTime) {
                    if (updatesProcessed >= 10000) {
                        throw new Error(
                            "Process update limit exceeded. Check scheduling intervals.",
                        );
                    }

                    const elapsedTime =
                        process.duration === null
                            ? interval
                            : Math.min(interval, process.duration);

                    definition.update({
                        entity,
                        process,
                        elapsedTime,
                        context: {
                            worldTime: process.nextUpdateTime,
                            interactionResolver: this.interactionResolver,
                        },
                    });

                    updatesProcessed++;

                    if (process.duration !== null) {
                        const remainingDuration = Math.max(
                            0,
                            process.duration - elapsedTime,
                        );

                        if (remainingDuration === 0) {
                            container.removeProcess(process.id);
                            break;
                        }

                        process.duration = remainingDuration;
                    }

                    const nextUpdateTime =
                        process.nextUpdateTime +
                        Math.min(
                            interval,
                            process.duration === null
                                ? interval
                                : process.duration,
                        );

                    container.updateProcess(process.id, {
                        duration: process.duration,
                        nextUpdateTime,
                    });

                    process = container.getProcess(process.id);

                    if (!process) break;
                }
            }
        }

        return updatesProcessed;
    }
}
