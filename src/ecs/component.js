export class Component {
    constructor() {
        if (new.target === Component) {
            throw new Error("Component is an abstract base class.");
        }
    }
}
