export class PlayerActionSystem {
    constructor({ entityManager }) {
        if (!entityManager) {
            throw new TypeError(
                "PlayerActionSystem requires an EntityManager.",
            );
        }

        this.entityManager = entityManager;
        this.actions = new Map();
    }

    registerAction(actionId, handler) {
        if (typeof actionId !== "string" || !actionId.trim()) {
            throw new TypeError("Action ID must be a non-empty string.");
        }

        if (typeof handler !== "function") {
            throw new TypeError("Action handler must be a function.");
        }

        if (this.actions.has(actionId)) {
            throw new Error(`Action already registered: ${actionId}`);
        }

        this.actions.set(actionId, handler);

        return this;
    }

    unregisterAction(actionId) {
        return this.actions.delete(actionId);
    }

    hasAction(actionId) {
        return this.actions.has(actionId);
    }

    execute(entityId, actionId, parameters = {}) {
        const failure = (reason) => ({
            success: false,
            actionId,
            entityId,
            actionCost: 0,
            executionDelay: 0,
            reason,
        });

        if (typeof actionId !== "string" || !actionId.trim()) {
            return failure("invalid_action_id");
        }

        if (
            !parameters ||
            typeof parameters !== "object" ||
            Array.isArray(parameters)
        ) {
            return failure("invalid_parameters");
        }

        const entity = this.entityManager.getEntity(entityId);

        if (!entity || !entity.active) {
            return failure("entity_not_found");
        }

        const handler = this.actions.get(actionId);

        if (!handler) {
            return failure("unknown_action");
        }

        const result = handler({
            entity,
            entityManager: this.entityManager,
            parameters,
        });

        if (
            !result ||
            typeof result !== "object" ||
            typeof result.success !== "boolean" ||
            typeof result.actionCost !== "number" ||
            !Number.isFinite(result.actionCost) ||
            result.actionCost < 0
        ) {
            throw new TypeError(
                `Action "${actionId}" returned an invalid result. ` +
                    "Handlers must return success and a non-negative actionCost.",
            );
        }

        const executionDelay = result.executionDelay ?? 0;

        if (
            typeof executionDelay !== "number" ||
            !Number.isFinite(executionDelay) ||
            executionDelay < 0
        ) {
            throw new TypeError(
                `Action "${actionId}" returned an invalid executionDelay.`,
            );
        }

        return {
            ...result,
            executionDelay,
            actionId,
            entityId,
        };
    }
}
