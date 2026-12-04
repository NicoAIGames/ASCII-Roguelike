import { Component } from "../ecs/component.js";
import { requireNonEmptyString } from "./validation.js";

/**
 * Stores descriptive metadata and semantic classification tags for an entity.
 */
export class IdentityComponent extends Component {
    /**
     * Creates an identity component with deduplicated tags.
     *
     * @param {Object} options - Identity fields.
     * @param {string} options.name - Non-empty display name.
     * @param {string} [options.description=""] - Optional descriptive text.
     * @param {string[]} [options.tags=[]] - Non-empty classification tags.
     */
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

    /**
     * Checks whether the entity carries a given tag.
     *
     * @param {string} tag - Tag to test.
     * @returns {boolean} True if the tag is present.
     */
    hasTag(tag) {
        return this.tags.includes(tag);
    }

    /**
     * Adds a tag if it is not already present.
     *
     * @param {string} tag - Non-empty tag string.
     */
    addTag(tag) {
        requireNonEmptyString(tag, "tag");

        if (!this.hasTag(tag)) {
            this.tags.push(tag);
        }
    }

    /**
     * Removes a tag if present.
     *
     * @param {string} tag - Tag to remove.
     */
    removeTag(tag) {
        this.tags = this.tags.filter((existing) => existing !== tag);
    }
}
