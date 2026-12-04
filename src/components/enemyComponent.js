import { Component } from "../ecs/component.js";

export class EnemyComponent extends Component {
    constructor(archetypeId) {
        super();

        if (typeof archetypeId !== "string" || !archetypeId.trim()) {
            throw new TypeError(
                "Enemy archetype ID must be a non-empty string.",
            );
        }

        this.archetypeId = archetypeId;
    }

    getArchetypeId() {
        return this.archetypeId;
    }
}
