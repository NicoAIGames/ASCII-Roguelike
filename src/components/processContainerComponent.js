import { Component } from "../ecs/component.js";
import { ProcessStore } from "../processes/processStore.js";

/**
 * Attaches active ongoing processes to an entity.
 */
export class ProcessContainerComponent extends Component {
    constructor() {
        super();
        this.store = new ProcessStore();
    }

    addProcess(options) {
        return this.store.addProcess(options);
    }

    getProcesses(type = null) {
        return this.store.getProcesses(type);
    }

    getProcess(id) {
        return this.store.getProcess(id);
    }

    updateProcess(id, changes) {
        return this.store.updateProcess(id, changes);
    }

    removeProcess(id) {
        return this.store.removeProcess(id);
    }

    clearProcesses(type = null) {
        return this.store.clearProcesses(type);
    }
}
