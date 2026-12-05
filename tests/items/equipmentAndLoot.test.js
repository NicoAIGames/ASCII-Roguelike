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
import { CombatSystem } from "../../src/systems/combatSystem.js";
import { PositionComponent } from "../../src/components/positionComponent.js";
import { SpatialIndex } from "../../src/world/spatialIndex.js";
import { GridWorld } from "../../src/world/gridWorld.js";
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

test("LootSystem gears weak/basic humanoids with independent spawn vs drop tests per item rank", () => {
    const statResolver = new StatResolver();
    const equipmentSystem = new EquipmentSystem(statResolver);
    const lootSystem = new LootSystem(equipmentSystem);

    const weakItems = Array.from({ length: 10 }, () =>
        createItemInstance("goblin_shiv"),
    );

    // Weak rank: 0 Luck (25%) fails at roll=0.40; 10 Luck (50%) & 100 Luck (98%) succeed at roll=0.40.
    const lowLuckWeak = lootSystem.rollEnemyDrops(weakItems, {
        playerLuck: 0,
        random: () => 0.4,
    });
    assert.equal(lowLuckWeak.dropped.length, 0);
    assert.equal(lowLuckWeak.destroyedCount, 10);

    const tenLuckWeak = lootSystem.rollEnemyDrops(weakItems, {
        playerLuck: 10,
        random: () => 0.4,
    });
    assert.equal(tenLuckWeak.dropped.length, 10);

    // Mixed ranks on one enemy: basic item (15% at 0 Luck vs 30% at 100 Luck) tested independently per item.
    const mixedHeld = [
        createItemInstance("goblin_shiv"),
        createItemInstance("rusty_shortsword"),
    ];
    const mixedDropsAt100 = lootSystem.rollEnemyDrops(mixedHeld, {
        playerLuck: 100,
        random: () => 0.4,
    });
    // At 100 Luck & roll=0.40: weak drops (98% > 0.40), basic does not (30% < 0.40).
    assert.equal(mixedDropsAt100.dropped.length, 1);
    assert.equal(mixedDropsAt100.dropped[0].tier, "weak");

    // Stolen/picked ground items never suffer drop destruction even at 0 Luck & roll 0.99.
    const stolenItem = createItemInstance("goblin_shiv");
    stolenItem.skipDropDestruction = true;
    const mixedDrops = lootSystem.rollEnemyDrops(
        [stolenItem, createItemInstance("goblin_shiv")],
        { playerLuck: 0, random: () => 0.99 },
    );
    assert.equal(mixedDrops.dropped.length, 1);
    assert.equal(mixedDrops.dropped[0].instanceId, stolenItem.instanceId);
});

test("Dual-mode hands: shields double in mainHand, stack with 2 shields while keeping unarmed combat, and offhand weapons strike every 2nd turn", () => {
    const entityManager = new EntityManager();
    const statResolver = new StatResolver();
    const equipmentSystem = new EquipmentSystem(statResolver);

    const world = new GridWorld(5, 5, 1, "floor");
    const spatialIndex = new SpatialIndex(world, entityManager);
    const combatSystem = new CombatSystem({
        entityManager,
        spatialIndex,
        statResolver,
        random: () => 0,
    });

    const fighter = entityManager.createEntity("ShieldBrawler");
    fighter.addComponent(new PositionComponent(1, 1, 0));
    fighter.addComponent(
        new AttributeComponent({ strength: 1, toughness: 1, dexterity: 1 }),
    );
    fighter.addComponent(new StatModifierComponent());
    fighter.addComponent(
        new CombatStatsComponent({ damageDice: { count: 1, sides: 4, bonus: 0 } }),
    );
    fighter.addComponent(new HealthComponent(30, 30));
    fighter.addComponent(new InventoryComponent());
    fighter.addComponent(new EquipmentComponent());
    spatialIndex.addEntity(fighter);

    const baseStats = statResolver.getDerivedCombatStats(fighter);
    const inv = fighter.getComponent(InventoryComponent);
    const equip = fighter.getComponent(EquipmentComponent);

    // Equip Wooden Buckler (+1 flatArmor, +5% percentArmor, -1 toHit) in mainHand -> 2x (+2 flat, +10%).
    const mainShield = createItemInstance("wooden_buckler");
    inv.addItem(mainShield);
    assert.equal(
        equipmentSystem.equipFromInventory(fighter, mainShield.instanceId, "mainHand")
            .success,
        true,
    );
    assert.equal(
        statResolver.getDerivedCombatStats(fighter).flatArmor,
        baseStats.flatArmor + 2,
    );
    assert.equal(
        statResolver.getDerivedCombatStats(fighter).percentArmor,
        baseStats.percentArmor + 10,
    );

    // Equip second Wooden Buckler in offHand -> 1x stacks (+2 + 1 = +3 flat, +15%), still unarmed dice!
    const offShield = createItemInstance("wooden_buckler");
    inv.addItem(offShield);
    assert.equal(
        equipmentSystem.equipFromInventory(fighter, offShield.instanceId, "offHand")
            .success,
        true,
    );
    assert.equal(
        statResolver.getDerivedCombatStats(fighter).flatArmor,
        baseStats.flatArmor + 3,
    );
    assert.equal(
        statResolver.getDerivedCombatStats(fighter).percentArmor,
        baseStats.percentArmor + 15,
    );
    assert.deepEqual(fighter.getComponent(CombatStatsComponent).damageDice, {
        count: 1,
        sides: 4,
        bonus: 0,
    });

    // Swap mainHand + offHand to weapons: offhand fires an extra strike on every 2nd attack!
    equipmentSystem.unequipToInventory(fighter, "mainHand");
    equipmentSystem.unequipToInventory(fighter, "offHand");
    const sword = createItemInstance("rusty_shortsword");
    const shiv = createItemInstance("goblin_shiv");
    inv.addItem(sword);
    inv.addItem(shiv);
    equipmentSystem.equipFromInventory(fighter, sword.instanceId, "mainHand");
    equipmentSystem.equipFromInventory(fighter, shiv.instanceId, "offHand");

    const dummy = entityManager.createEntity("Dummy");
    dummy.addComponent(new PositionComponent(2, 1, 0));
    dummy.addComponent(new AttributeComponent({ toughness: 0 }));
    dummy.addComponent(new StatModifierComponent());
    dummy.addComponent(new CombatStatsComponent());
    dummy.addComponent(new HealthComponent(200, 200));
    spatialIndex.addEntity(dummy);

    const firstAttack = combatSystem.attack(fighter.id, dummy.id);
    assert.equal(firstAttack.hit, true);
    assert.equal(firstAttack.offhandStrike, null);

    const secondAttack = combatSystem.attack(fighter.id, dummy.id);
    assert.equal(secondAttack.hit, true);
    assert.ok(secondAttack.offhandStrike?.hit);

    // Off-hand weapon WITHOUT a main-hand weapon: turn 1 swings ONLY unarmed, turn 2 swings ONLY offHand weapon.
    const loneFighter = entityManager.createEntity("OffhandOnly");
    loneFighter.addComponent(new PositionComponent(1, 2, 0));
    loneFighter.addComponent(
        new AttributeComponent({ strength: 1, toughness: 1, dexterity: 1 }),
    );
    loneFighter.addComponent(new StatModifierComponent());
    loneFighter.addComponent(
        new CombatStatsComponent({ damageDice: { count: 1, sides: 4, bonus: 0 } }),
    );
    loneFighter.addComponent(new HealthComponent(30, 30));
    loneFighter.addComponent(new InventoryComponent());
    loneFighter.addComponent(new EquipmentComponent());
    spatialIndex.addEntity(loneFighter);

    const loneInv = loneFighter.getComponent(InventoryComponent);
    const loneShiv = createItemInstance("goblin_shiv");
    loneInv.addItem(loneShiv);
    equipmentSystem.equipFromInventory(
        loneFighter,
        loneShiv.instanceId,
        "offHand",
    );

    const turn1 = combatSystem.attack(loneFighter.id, dummy.id);
    assert.equal(turn1.attackSource, "unarmed");
    assert.equal(turn1.offhandStrike, null);

    const turn2 = combatSystem.attack(loneFighter.id, dummy.id);
    assert.equal(turn2.attackSource, "offhand");
    assert.equal(turn2.offhandStrike, null);
});
