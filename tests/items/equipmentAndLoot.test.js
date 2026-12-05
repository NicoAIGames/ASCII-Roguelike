import test from "node:test";
import assert from "node:assert/strict";

import { EntityManager } from "../../src/ecs/entityManager.js";
import { AttributeComponent } from "../../src/components/attributeComponent.js";
import { StatModifierComponent } from "../../src/components/statModifierComponent.js";
import { CombatStatsComponent } from "../../src/components/combatStatsComponent.js";
import { HealthComponent } from "../../src/components/healthComponent.js";
import { InventoryComponent } from "../../src/components/inventoryComponent.js";
import { EquipmentComponent } from "../../src/components/equipmentComponent.js";
import { StatResolver } from "../../src/systems/statResolver.js";
import { EquipmentSystem } from "../../src/systems/equipmentSystem.js";
import { LootSystem } from "../../src/systems/lootSystem.js";
import {
    ALL_EQUIPMENT_SLOTS,
    RING_SLOT_IDS,
    EQUIPMENT_SLOT_MAP,
} from "../../src/items/equipmentSlots.js";
import { createItemInstance } from "../../src/items/itemDefinitions.js";

test("Equipment anatomy includes 10 finger ring slots, Gloves (not Hands), and ADOM/Qud ranged/utility slots", () => {
    assert.equal(RING_SLOT_IDS.length, 10);
    assert.ok(EQUIPMENT_SLOT_MAP.gloves);
    assert.equal(EQUIPMENT_SLOT_MAP.hands, undefined);
    for (const slotId of [
        "mainHand",
        "offHand",
        "missileWeapon",
        "ammunition",
        "thrownWeapon",
        "tool",
        "head",
        "face",
        "neck",
        "back",
        "body",
        "girdle",
        "bracers",
        "gloves",
        "legs",
        "boots",
    ]) {
        assert.ok(EQUIPMENT_SLOT_MAP[slotId], `Missing slot ${slotId}`);
    }
    assert.equal(ALL_EQUIPMENT_SLOTS.length, 26);
});

test("EquipmentSystem equips 10 rings, enforces Strength requirements, and applies/removes trade-off modifiers", () => {
    const entityManager = new EntityManager();
    const actor = entityManager.createEntity("Hero");
    actor.addComponent(new AttributeComponent({ strength: 1, toughness: 1, dexterity: 1 }));
    actor.addComponent(new StatModifierComponent());
    actor.addComponent(new CombatStatsComponent({ damageDice: { count: 1, sides: 4, bonus: 0 } }));
    actor.addComponent(new HealthComponent(15, 15));
    actor.addComponent(new InventoryComponent());
    actor.addComponent(new EquipmentComponent());

    const statResolver = new StatResolver();
    const equipmentSystem = new EquipmentSystem(statResolver);
    const inventory = actor.getComponent(InventoryComponent);
    const equipment = actor.getComponent(EquipmentComponent);

    // Fill all 10 finger slots with Copper Rings of Might (+1 STR, -1 Evasion).
    for (let i = 0; i < 10; i++) {
        const ring = createItemInstance("copper_strength_ring");
        inventory.addItem(ring);
        const res = equipmentSystem.equipFromInventory(actor, ring.instanceId);
        assert.equal(res.success, true);
    }
    assert.equal(equipment.getEquippedItems().length, 10);
    assert.equal(statResolver.getEffectiveAttributes(actor).strength, 11);

    // Spiked Iron Cuirass (req STR 2) succeeds now (+4 flat armor, -10% percent armor).
    const cuirass = createItemInstance("spiked_iron_cuirass");
    inventory.addItem(cuirass);
    const baselinePct = statResolver.getDerivedCombatStats(actor).percentArmor;
    const baselineFlat = statResolver.getDerivedCombatStats(actor).flatArmor;
    assert.equal(equipmentSystem.equipFromInventory(actor, cuirass.instanceId).success, true);

    const withCuirass = statResolver.getDerivedCombatStats(actor);
    assert.ok(withCuirass.flatArmor > baselineFlat);
    assert.ok(withCuirass.percentArmor < baselinePct);

    // Unequipping restores original armor cleanly.
    assert.equal(equipmentSystem.unequipToInventory(actor, "body").success, true);
    assert.equal(statResolver.getDerivedCombatStats(actor).flatArmor, baselineFlat);

    // Strength requirement blocks Heavy Iron Cleaver when STR < 3.
    const weakActor = entityManager.createEntity("Weak");
    weakActor.addComponent(new AttributeComponent({ strength: 1 }));
    weakActor.addComponent(new StatModifierComponent());
    weakActor.addComponent(new InventoryComponent());
    weakActor.addComponent(new EquipmentComponent());
    const cleaver = createItemInstance("heavy_iron_cleaver");
    weakActor.getComponent(InventoryComponent).addItem(cleaver);

    const blocked = equipmentSystem.equipFromInventory(weakActor, cleaver.instanceId);
    assert.equal(blocked.success, false);
    assert.equal(blocked.reason, "strength_too_low");
});

test("LootSystem gears weak/basic humanoids and scales drop survival logarithmically with Luck", () => {
    const statResolver = new StatResolver();
    const equipmentSystem = new EquipmentSystem(statResolver);
    const lootSystem = new LootSystem(equipmentSystem);

    const dummyItems = Array.from({ length: 10 }, () =>
        createItemInstance("goblin_shiv"),
    );

    // At 0 Luck and roll=0.70, base 65% destroys all items; at Luck 100 (~86%), roll=0.70 survives.
    const lowLuckDrops = lootSystem.rollEnemyDrops(dummyItems, {
        playerLuck: 0,
        random: () => 0.7,
    });
    assert.equal(lowLuckDrops.dropped.length, 0);
    assert.equal(lowLuckDrops.destroyedCount, 10);

    const highLuckDrops = lootSystem.rollEnemyDrops(dummyItems, {
        playerLuck: 100,
        random: () => 0.7,
    });
    assert.equal(highLuckDrops.dropped.length, 10);
    assert.equal(highLuckDrops.destroyedCount, 0);
});
