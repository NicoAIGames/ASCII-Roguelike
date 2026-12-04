import { Component } from "./component.js";

/**
 * Represents a game object in the ECS architecture.
 * Holds at most one component instance per component class, keyed by constructor.
 */
export class Entity {
    /**
     * Creates a new active entity.
     *
     * @param {number} id - Unique non-negative integer entity identifier.
     * @param {string} [name="Entity"] - Human-readable label for debugging/display.
     */
    constructor(id, name = "Entity") {
        if (!Number.isInteger(id) || id < 0) {
            throw new Error("Entity ID must be a non-negative integer.");
        }

        this.id = id;
        this.name = name;
        this.components = new Map();
        this.active = true;
    }

    /**
     * Attaches a component instance to this entity, replacing any existing
     * component of the same concrete class.
     *
     * @param {Component} component - Component instance to attach.
     * @returns {Entity} This entity for method chaining.
     */
    addComponent(component) {
        if (!(component instanceof Component)) {
            throw new Error("Invalid component.");
        }

        // Key by constructor so lookups by component class run in O(1).
        this.components.set(component.constructor, component);
        return this;
    }

    /**
     * Retrieves the attached component of the given class, if present.
     *
     * @param {Function} ComponentType - Component constructor/class.
     * @returns {Component|undefined} The component instance, or undefined.
     */
    getComponent(ComponentType) {
        return this.components.get(ComponentType);
    }

    /**
     * Checks whether this entity has a component of the given class.
     *
     * @param {Function} ComponentType - Component constructor/class.
     * @returns {boolean} True if the component is attached.
     */
    hasComponent(ComponentType) {
        return this.components.has(ComponentType);
    }

    /**
     * Detaches a component of the given class from this entity.
     *
     * @param {Function} ComponentType - Component constructor/class.
     * @returns {boolean} True if a component was removed.
     */
    removeComponent(ComponentType) {
        return this.components.delete(ComponentType);
    }

    /**
     * Deactivates this entity and clears all attached components.
     */
    destroy() {
        this.active = false;
        this.components.clear();
    }
}
