export class System {
    constructor(requiredComponents = []) {
        this.requiredComponents = requiredComponents;
        this.enabled = true;
    }

    getRelevantEntities(entityManager) {
        if (this.requiredComponents.length === 0) {
            return entityManager.getAllEntities();
        }

        return entityManager.getEntitiesWith(...this.requiredComponents);
    }

    update(context) {
        throw new Error(`${this.constructor.name} must implement update().`);
    }
}
