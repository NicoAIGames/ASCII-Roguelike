import { Component } from "../ecs/component.js";

/**
 * Stores carried backpack items and computes carried weight.
 * Shared identically by the player and humanoid enemies.
 */
export class InventoryComponent extends Component {
    constructor(initialItems = []) {
        super();
        if (!Array.isArray(initialItems)) {
            throw new TypeError("Initial items must be an array.");
        }
        this.items = [...initialItems];
    }

    addItem(item) {
        if (!item || typeof item !== "object" || !item.instanceId) {
            throw new TypeError("A valid item instance is required.");
        }
        this.items.push(item);
        return item;
    }

    removeItem(instanceId) {
        const index = this.items.findIndex(
            (item) => item.instanceId === instanceId,
        );
        if (index === -1) return null;
        return this.items.splice(index, 1)[0];
    }

    getItem(instanceId) {
        return this.items.find((item) => item.instanceId === instanceId) ?? null;
    }

    getItems() {
        return [...this.items];
    }

    getTotalWeight() {
        return this.items.reduce((sum, item) => sum + (item.weight ?? 0), 0);
    }

    clearItems() {
        const removed = [...this.items];
        this.items = [];
        return removed;
    }
}
