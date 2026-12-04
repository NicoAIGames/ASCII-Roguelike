import { Component } from "../ecs/component.js";

/**
 * Stores an entity's discrete integer grid coordinates `(x, y, z)`.
 * Typically `x` and `y` denote tile coordinates and `z` denotes dungeon depth/floor.
 */
export class PositionComponent extends Component {
    /**
     * Creates a position component with integer coordinates.
     *
     * @param {number} x - Integer horizontal grid coordinate.
     * @param {number} y - Integer vertical grid coordinate.
     * @param {number} [z=0] - Integer floor/depth coordinate.
     */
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
