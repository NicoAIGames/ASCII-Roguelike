import { Component } from "../ecs/component.js";
import { ProcessStore } from "../processes/processStore.js";

/**
 * Attaches active ongoing processes to an entity, delegating storage and
 * lifecycle operations to an internal `ProcessStore`.
 */
export class ProcessContainerComponent extends Component {
    /**
     * Creates an empty process container component.
     */
    constructor() {
        super();
        this.store = new ProcessStore();
    }

    /**
     * Registers and starts a new ongoing process on this entity.
     *
     * @param {Object} options - Process creation options forwarded to `ProcessStore`.
     * @returns {Object} The newly created process record.
     */
    addProcess(options) {
        return this.store.addProcess(options);
    }

    /**
     * Retrieves all active processes, optionally filtered by process type.
     *
     * @param {string|null} [type=null] - Process type filter, or `null` for all.
     * @returns {Array<Object>} Matching process records.
     */
    getProcesses(type = null) {
        return this.store.getProcesses(type);
    }

    /**
     * Looks up a single process by its identifier.
     *
     * @param {string} id - Process identifier.
     * @returns {Object|undefined} The matching process record, if present.
     */
    getProcess(id) {
        return this.store.getProcess(id);
    }

    /**
     * Applies partial updates to an existing process record.
     *
     * @param {string} id - Process identifier.
     * @param {Object} changes - Fields to update.
     * @returns {Object|null} Updated process record, or null if not found.
     */
    updateProcess(id, changes) {
        return this.store.updateProcess(id, changes);
    }

    /**
     * Removes a process by its identifier.
     *
     * @param {string} id - Process identifier.
     * @returns {boolean} True if the process was found and removed.
     */
    removeProcess(id) {
        return this.store.removeProcess(id);
    }

    /**
     * Clears all processes, or only those matching a specific type.
     *
     * @param {string|null} [type=null] - Process type to clear, or `null` for all.
     * @returns {number} Number of processes removed.
     */
    clearProcesses(type = null) {
        return this.store.clearProcesses(type);
    }
}
