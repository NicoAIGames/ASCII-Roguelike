import { Component } from "../ecs/component.js";
import { requireNonNegative, requirePositive } from "./validation.js";

export class PhysicalComponent extends Component {
    constructor({ massKg, volumeM3, durability = null, maxDurability = null }) {
        super();

        requireNonNegative(massKg, "massKg");
        requirePositive(volumeM3, "volumeM3");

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
