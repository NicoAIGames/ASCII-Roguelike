import { Component } from "../ecs/component.js";
import { requireNonEmptyString } from "./validation.js";

export class IdentityComponent extends Component {
    constructor({ name, description = "", tags = [] }) {
        super();

        requireNonEmptyString(name, "name");

        if (typeof description !== "string") {
            throw new TypeError("description must be a string.");
        }

        if (!Array.isArray(tags)) {
            throw new TypeError("tags must be an array.");
        }

        for (const tag of tags) {
            requireNonEmptyString(tag, "tag");
        }

        this.name = name;
        this.description = description;
        this.tags = [...new Set(tags)];
    }

    hasTag(tag) {
        return this.tags.includes(tag);
    }

    addTag(tag) {
        requireNonEmptyString(tag, "tag");

        if (!this.hasTag(tag)) {
            this.tags.push(tag);
        }
    }

    removeTag(tag) {
        this.tags = this.tags.filter((existing) => existing !== tag);
    }
}
