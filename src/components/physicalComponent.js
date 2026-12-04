import { Component } from "../ecs/component.js";
import { requireNonNegative, requirePositive } from "./validation.js";

/**
 * Stores an entity's physical properties: mass, volume, and optional durability.
 * Invariant: `durability` and `maxDurability` are either both `null` or satisfy
 * `0 <= durability <= maxDurability` with `maxDurability > 0`.
 */
export class PhysicalComponent extends Component {
    /**
     * Creates a physical properties component.
     *
     * @param {Object} options - Physical property values.
     * @param {number} options.massKg - Non-negative mass in kilograms.
     * @param {number} options.volumeM3 - Positive volume in cubic meters.
     * @param {number|null} [options.durability=null] - Current durability, or `null` if indestructible/untracked.
     * @param {number|null} [options.maxDurability=null] - Maximum durability, or `null` when `durability` is `null`.
     */
    constructor({ massKg, volumeM3, durability = null, maxDurability = null }) {
        super();

        requireNonNegative(massKg, "massKg");
        requirePositive(volumeM3, "volumeM3");

        // Enforce all-or-nothing durability tracking to avoid half-initialized state.
        if ((durability === null) !== (maxDurability === null)) {
            throw new Error(
                "durability and maxDurability must both be provided.",
            );
        }

        if (durability !== null) {
            requireNonNegative(durability, "durability");
            requirePositive(maxDurability, "maxDurability");

            if (durability > maxDurability) {
                throw new RangeError("durability cannot exceed maxDurability.");
            }
        }

        this.massKg = massKg;
        this.volumeM3 = volumeM3;
        this.durability = durability;
        this.maxDurability = maxDurability;
    }
}
