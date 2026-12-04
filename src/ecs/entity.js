import { Component } from "./component.js";

export class Entity {
    constructor(id, name = "Entity") {
        if (!Number.isInteger(id) || id < 0) {
            throw new Error("Entity ID must be a non-negative integer.");
        }

        this.id = id;
        this.name = name;
        this.components = new Map();
        this.active = true;
    }

    addComponent(component) {
        if (!(component instanceof Component)) {
            throw new Error("Invalid component.");
        }

        this.components.set(component.constructor, component);
        return this;
    }

    getComponent(ComponentType) {
        return this.components.get(ComponentType);
    }

    hasComponent(ComponentType) {
        return this.components.has(ComponentType);
    }

    removeComponent(ComponentType) {
        return this.components.delete(ComponentType);
    }

    destroy() {
        this.active = false;
        this.components.clear();
    }
}
