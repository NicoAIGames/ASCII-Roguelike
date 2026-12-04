/**
 * Registry and dispatcher for named player actions, validating inputs and
 * enforcing that handlers return standardized timing/outcome payloads.
 */
export class PlayerActionSystem {
    /**
     * @param {object} options
     * @param {object} options.entityManager - Entity manager used to look up acting entities.
     */
    constructor({ entityManager }) {
        if (!entityManager) {
            throw new TypeError(
                "PlayerActionSystem requires an EntityManager.",
            );
        }

        this.entityManager = entityManager;
        this.actions = new Map();
    }

    /**
     * Registers a named action handler function.
     *
     * @param {string} actionId - Unique action identifier.
     * @param {Function} handler - Callback receiving `{ entity, entityManager, parameters }`.
     * @returns {PlayerActionSystem} `this` for chaining.
     */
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

    /**
     * Removes a registered action handler by ID.
     *
     * @param {string} actionId - Action identifier.
     * @returns {boolean} True if an action was removed.
     */
    unregisterAction(actionId) {
        return this.actions.delete(actionId);
    }

    /**
     * Checks whether an action handler is registered under `actionId`.
     *
     * @param {string} actionId - Action identifier.
     * @returns {boolean}
     */
    hasAction(actionId) {
        return this.actions.has(actionId);
    }

    /**
     * Validates inputs and invokes the registered handler for `actionId` on
     * `entityId`, normalizing `executionDelay` (default 0) and attaching `actionId`
     * and `entityId` to the returned result.
     *
     * @param {number} entityId - Acting entity ID.
     * @param {string} actionId - Registered action identifier.
     * @param {object} [parameters={}] - Plain object of action parameters.
     * @returns {object} Standardized action result payload.
     */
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

        // Enforce handler contract so downstream timing resolvers always receive
        // valid boolean success and non-negative numeric cost/delay fields.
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
