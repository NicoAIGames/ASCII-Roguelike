import { Component } from "../ecs/component.js";

export class CombatStatsComponent extends Component {
    constructor({ damageDice = { count: 1, sides: 4, bonus: 0 } } = {}) {
        super();
        this.damageDice = this.validateDamageDice(damageDice);
    }

    validateDamageDice(dice) {
        if (!dice || typeof dice !== "object") {
            throw new TypeError("Damage dice must be an object.");
        }

        const { count, sides, bonus = 0 } = dice;

        if (!Number.isInteger(count) || count <= 0) {
            throw new RangeError("Dice count must be a positive integer.");
        }

        if (!Number.isInteger(sides) || sides <= 0) {
            throw new RangeError("Dice sides must be a positive integer.");
        }

        if (!Number.isFinite(bonus)) {
            throw new TypeError("Dice bonus must be a finite number.");
        }

        return { count, sides, bonus };
    }

    getDamageDice() {
        return { ...this.damageDice };
    }

    setDamageDice(dice) {
        this.damageDice = this.validateDamageDice(dice);
        return this;
    }
}
