import { Component } from "../ecs/component.js";
import {
    ALL_EQUIPMENT_SLOTS,
    EQUIPMENT_SLOT_MAP,
    isItemCompatibleWithSlot,
    getCompatibleSlotIds,
} from "../items/equipmentSlots.js";

/**
 * Stores equipped item instances across all body, weapon, ranged, utility, and
 * 10 finger ring slots. Shared identically by player and humanoid enemies.
 */
export class EquipmentComponent extends Component {
    constructor() {
        super();
        this.slots = new Map();
        for (const slot of ALL_EQUIPMENT_SLOTS) {
            this.slots.set(slot.id, null);
        }
    }

    getItemInSlot(slotId) {
        return this.slots.get(slotId) ?? null;
    }

    getSlots() {
        return ALL_EQUIPMENT_SLOTS.map((slot) => ({
            ...slot,
            item: this.slots.get(slot.id) ?? null,
        }));
    }

    getEquippedItems() {
        const equipped = [];
        for (const [slotId, item] of this.slots.entries()) {
            if (item) {
                equipped.push({ slotId, item });
            }
        }
        return equipped;
    }

    /** Picks the first empty compatible slot (or first compatible slot if all are full). */
    findTargetSlotForItem(item) {
        const compatible = getCompatibleSlotIds(item.slotType);
        if (compatible.length === 0) return null;

        const empty = compatible.find((slotId) => !this.slots.get(slotId));
        return empty ?? compatible[0];
    }

    /**
     * Equips `item` into `slotId`, returning the previously equipped item (or null).
     */
    equip(slotId, item) {
        if (!EQUIPMENT_SLOT_MAP[slotId]) {
            throw new TypeError(`Unknown equipment slot: ${slotId}`);
        }
        if (!isItemCompatibleWithSlot(item.slotType, slotId)) {
            throw new TypeError(
                `Item slotType "${item.slotType}" is incompatible with "${slotId}".`,
            );
        }

        const previous = this.slots.get(slotId) ?? null;
        this.slots.set(slotId, item);
        return previous;
    }

    /** Unequips and returns the item in `slotId`, or null if empty. */
    unequip(slotId) {
        if (!this.slots.has(slotId)) return null;
        const previous = this.slots.get(slotId);
        this.slots.set(slotId, null);
        return previous;
    }

    getTotalWeight() {
        let total = 0;
        for (const item of this.slots.values()) {
            if (item) total += item.weight ?? 0;
        }
        return total;
    }

    clearAll() {
        const removed = [];
        for (const [slotId, item] of this.slots.entries()) {
            if (item) {
                removed.push({ slotId, item });
                this.slots.set(slotId, null);
            }
        }
        return removed;
    }
}
