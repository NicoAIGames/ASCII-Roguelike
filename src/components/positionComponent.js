import { Component } from "../ecs/component.js";

export class PositionComponent extends Component {
    constructor(x, y, z = 0) {
        super();

        for (const [name, value] of Object.entries({ x, y, z })) {
            if (!Number.isInteger(value)) {
                throw new TypeError(`${name} must be an integer.`);
            }
        }

        this.x = x;
        this.y = y;
        this.z = z;
    }
}
