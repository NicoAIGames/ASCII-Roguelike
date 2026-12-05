import { Component } from "../ecs/component.js";

/**
 * Tracks active Stamina and Mana resource pools (`0 <= current <= maximum`).
 */
export class ResourcePoolComponent extends Component {
    constructor({
        stamina = 25,
        maxStamina = 25,
        mana = 25,
        maxMana = 25,
    } = {}) {
        super();
        this.maxStamina = Math.max(1, Math.round(maxStamina));
        this.stamina = Math.min(this.maxStamina, Math.max(0, Math.round(stamina)));
        this.maxMana = Math.max(1, Math.round(maxMana));
        this.mana = Math.min(this.maxMana, Math.max(0, Math.round(mana)));
    }

    /** Updates resource caps while preserving valid clamped current values. */
    syncMaxima(maxStamina, maxMana) {
        const nextMaxStamina = Math.max(1, Math.round(maxStamina));
        const nextMaxMana = Math.max(1, Math.round(maxMana));
        this.maxStamina = nextMaxStamina;
        this.stamina = Math.min(this.stamina, nextMaxStamina);
        this.maxMana = nextMaxMana;
        this.mana = Math.min(this.mana, nextMaxMana);
    }

    hasStamina(amount) {
        return this.stamina >= amount;
    }

    spendStamina(amount) {
        if (amount <= 0) return true;
        if (!this.hasStamina(amount)) return false;
        this.stamina -= amount;
        return true;
    }

    restoreStamina(amount) {
        if (amount <= 0) return 0;
        const next = Math.min(this.maxStamina, this.stamina + amount);
        const gained = next - this.stamina;
        this.stamina = next;
        return gained;
    }

    hasMana(amount) {
        return this.mana >= amount;
    }

    spendMana(amount) {
        if (amount <= 0) return true;
        if (!this.hasMana(amount)) return false;
        this.mana -= amount;
        return true;
    }

    restoreMana(amount) {
        if (amount <= 0) return 0;
        const next = Math.min(this.maxMana, this.mana + amount);
        const gained = next - this.mana;
        this.mana = next;
        return gained;
    }

    getSummary() {
        return {
            stamina: { current: this.stamina, maximum: this.maxStamina },
            mana: { current: this.mana, maximum: this.maxMana },
        };
    }
}
