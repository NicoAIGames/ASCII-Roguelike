/**
 * Abstract base class for all Entity-Component-System (ECS) data components.
 * Entities index components by their concrete constructor, so subclasses should
 * represent distinct component types.
 */
export class Component {
    /**
     * Prevents direct instantiation of the abstract base class.
     */
    constructor() {
        if (new.target === Component) {
            throw new Error("Component is an abstract base class.");
        }
    }
}
