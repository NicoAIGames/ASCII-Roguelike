import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { Component } from "../../src/ecs/component.js";
import { Entity } from "../../src/ecs/entity.js";
import { EntityManager } from "../../src/ecs/entityManager.js";
import { System } from "../../src/ecs/system.js";
import { EventBus } from "../../src/core/eventBus.js";

class Position extends Component {
    constructor(x, y) {
        super();
        this.x = x;
        this.y = y;
    }
}

class Health extends Component {
    constructor(hp) {
        super();
        this.hp = hp;
    }
}

describe("ECS Foundation", () => {
    it("creates entities with unique IDs", () => {
        const manager = new EntityManager();

        const first = manager.createEntity("Player");
        const second = manager.createEntity("Goblin");

        assert.notEqual(first.id, second.id);
    });

    it("adds and retrieves components", () => {
        const entity = new Entity(1);

        entity.addComponent(new Position(5, 10));

        assert.equal(entity.hasComponent(Position), true);
        assert.equal(entity.getComponent(Position).x, 5);
        assert.equal(entity.getComponent(Position).y, 10);
    });

    it("finds entities with specific components", () => {
        const manager = new EntityManager();

        const player = manager.createEntity("Player");
        const goblin = manager.createEntity("Goblin");
        const rock = manager.createEntity("Rock");

        player.addComponent(new Position(1, 1));
        player.addComponent(new Health(100));

        goblin.addComponent(new Position(2, 2));
        goblin.addComponent(new Health(20));

        rock.addComponent(new Position(3, 3));

        const livingEntities = manager.getEntitiesWith(Position, Health);

        assert.equal(livingEntities.length, 2);
    });

    it("removes destroyed entities", () => {
        const manager = new EntityManager();

        const entity = manager.createEntity("Goblin");

        assert.equal(manager.destroyEntity(entity.id), true);
        assert.equal(manager.getEntity(entity.id), undefined);
    });

    it("allows systems to filter relevant entities", () => {
        class HealthSystem extends System {
            constructor() {
                super([Health]);
            }

            update(context) {
                return this.getRelevantEntities(context.entityManager);
            }
        }

        const manager = new EntityManager();

        const player = manager.createEntity("Player");
        player.addComponent(new Health(100));

        const rock = manager.createEntity("Rock");
        rock.addComponent(new Position(1, 1));

        const system = new HealthSystem();

        assert.equal(system.update({ entityManager: manager }).length, 1);
    });

    it("publishes and receives events", () => {
        const bus = new EventBus();

        let received = false;

        bus.on("test:event", () => {
            received = true;
        });

        bus.emit("test:event");

        assert.equal(received, true);
    });
});
