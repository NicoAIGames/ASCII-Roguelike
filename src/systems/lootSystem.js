import { InventoryComponent } from "../components/inventoryComponent.js";
import { EquipmentComponent } from "../components/equipmentComponent.js";
import { RING_SLOT_IDS, getCompatibleSlotIds } from "../items/equipmentSlots.js";
import { createItemInstance } from "../items/itemDefinitions.js";
import {
    computeLuckDropSurvivalChance,
    computeLuckLootSpawnChance,
} from "./attributeRules.js";

const WEAK_WEAPONS = ["cracked_club", "goblin_shiv"];
const BASIC_WEAPONS = ["rusty_shortsword", "goblin_shiv", "cracked_club"];
const QUALITY_WEAPONS = ["heavy_iron_cleaver", "rusty_shortsword"];

const WEAK_ARMOR = ["tattered_tunic", "leather_cap", "patched_boots"];
const BASIC_ARMOR = [
    "wooden_buckler",
    "leather_gloves",
    "padded_cloak",
    "copper_goggles",
    "raider_girdle",
    "tattered_tunic",
    "leather_cap",
    "patched_boots",
];
const QUALITY_GEAR = [
    "spiked_iron_cuirass",
    "bracers_of_warding",
    "copper_strength_ring",
    "nimble_silver_ring",
    "shortbow",
];
const EXTRA_BAG_LOOT = [
    "throwing_knife",
    "wooden_arrows",
    "brass_lantern",
    "patched_boots",
];

function pickOne(list, random) {
    return list[Math.floor(random() * list.length)];
}

/**
 * Extracts all equipped + carried items from an entity before destruction.
 */
export function extractEntityHeldItems(entity) {
    const items = [];
    const equipment = entity.getComponent(EquipmentComponent);
    const inventory = entity.getComponent(InventoryComponent);

    if (equipment) {
        for (const { item } of equipment.clearAll()) {
            items.push(item);
        }
    }

    if (inventory) {
        for (const item of inventory.clearItems()) {
            items.push(item);
        }
    }

    return items;
}

/**
 * Equips humanoid enemies using the shared Inventory + Equipment pipeline and
 * computes Luck-scaled loot drops on death.
 */
export class LootSystem {
    constructor(equipmentSystem) {
        this.equipmentSystem = equipmentSystem;
    }

    /**
     * Generates and equips starting gear on a humanoid `enemy` based on its
     * `lootProfile` (`"weak"` or `"basic"`), dungeon `depth`, `enemyDifficulty`,
     * and `playerLuck` via `computeLuckLootSpawnChance` (independent of drop odds).
     */
    populateHumanoidGear(
        enemy,
        {
            lootProfile = "weak",
            depth = 1,
            enemyDifficulty = 1,
            playerLuck = 0,
            random = Math.random,
        } = {},
    ) {
        const inventory = enemy.getComponent(InventoryComponent);
        const equipment = enemy.getComponent(EquipmentComponent);
        if (!inventory || !equipment) return;

        // Avoid re-populating an enemy that already carries gear.
        if (
            equipment.getEquippedItems().length > 0 ||
            inventory.getItems().length > 0
        ) {
            return;
        }

        const weakSpawnChance = computeLuckLootSpawnChance(playerLuck, {
            tier: "weak",
            depth,
            enemyDifficulty,
        });
        const basicSpawnChance = computeLuckLootSpawnChance(playerLuck, {
            tier: "basic",
            depth,
            enemyDifficulty,
        });
        const qualitySpawnChance = computeLuckLootSpawnChance(playerLuck, {
            tier: "quality",
            depth,
            enemyDifficulty,
        });

        if (lootProfile === "weak") {
            // Weak mobs carry a weak/basic weapon and separately test weak/basic armor spawn.
            const weaponId =
                random() < basicSpawnChance
                    ? pickOne(BASIC_WEAPONS, random)
                    : pickOne(WEAK_WEAPONS, random);

            const weapon = createItemInstance(weaponId);
            inventory.addItem(weapon);
            this.equipmentSystem.equipFromInventory(enemy, weapon.instanceId);

            if (random() < weakSpawnChance) {
                const armorId =
                    random() < basicSpawnChance
                        ? pickOne(BASIC_ARMOR, random)
                        : pickOne(WEAK_ARMOR, random);
                const armor = createItemInstance(armorId);
                inventory.addItem(armor);
                this.equipmentSystem.equipFromInventory(
                    enemy,
                    armor.instanceId,
                );
            }

            return;
        }

        // Basic / stronger humanoids carry a weapon + 1–2 armor pieces + optional extra item.
        const weaponPool =
            random() < qualitySpawnChance ? QUALITY_WEAPONS : BASIC_WEAPONS;
        const primaryWeapon = createItemInstance(pickOne(weaponPool, random));
        inventory.addItem(primaryWeapon);
        const weaponEquip = this.equipmentSystem.equipFromInventory(
            enemy,
            primaryWeapon.instanceId,
        );
        if (!weaponEquip.success) {
            // Fall back to basic sword if enemy STR couldn't wield quality heavy weapon.
            inventory.removeItem(primaryWeapon.instanceId);
            const fallback = createItemInstance("rusty_shortsword");
            inventory.addItem(fallback);
            this.equipmentSystem.equipFromInventory(enemy, fallback.instanceId);
        }

        const armorSlotsTarget = random() < basicSpawnChance * 2 ? 2 : 1;
        for (let i = 0; i < armorSlotsTarget; i++) {
            const gearPool =
                random() < qualitySpawnChance ? QUALITY_GEAR : BASIC_ARMOR;
            const piece = createItemInstance(pickOne(gearPool, random));
            inventory.addItem(piece);
            this.equipmentSystem.equipFromInventory(enemy, piece.instanceId);
        }

        if (random() < weakSpawnChance) {
            inventory.addItem(
                createItemInstance(pickOne(EXTRA_BAG_LOOT, random)),
            );
        }
    }

    /**
     * Heuristic combat/value score used by humanoid AI to decide whether a ground
     * item upgrades an equipped slot (higher is better).
     */
    evaluateItemScore(item, slotId = null) {
        if (!item) return 0;

        let score = 0;
        if (item.handCategory === "weapon" && item.damageDice) {
            const avgDice =
                item.damageDice.count * ((item.damageDice.sides + 1) / 2) +
                (item.damageDice.bonus ?? 0);
            score += avgDice * (slotId === "offHand" ? 0.65 : 1.5);
        }

        const modScale =
            slotId === "mainHand" && item.handCategory === "shield" ? 2 : 1;

        for (const mod of item.modifiers ?? []) {
            const val = mod.value * modScale;
            switch (mod.stat) {
                case "flatArmor":
                    score += val * 2.2;
                    break;
                case "percentArmor":
                    score += val * 0.4;
                    break;
                case "strength":
                case "constitution":
                case "toughness":
                case "dexterity":
                    score += val * 2;
                    break;
                case "toHit":
                case "evasion":
                    score += val * 0.9;
                    break;
                default:
                    score += val * 0.5;
                    break;
            }
        }

        return score;
    }

    /**
     * Finds the best slot on `actor` where `item` is an upgrade (either empty
     * compatible slot or strictly higher score than currently equipped gear).
     */
    findUpgradeSlotForActor(actor, item) {
        const equipment = actor.getComponent(EquipmentComponent);
        if (!equipment || !item) return null;

        const effectiveAttrs =
            this.equipmentSystem.statResolver.getEffectiveAttributes(actor);
        if ((item.strengthReq ?? 0) > effectiveAttrs.strength) {
            return null;
        }

        const itemScore = this.evaluateItemScore(item);

        if (item.slotType === "ring") {
            const emptyRingSlot = RING_SLOT_IDS.find(
                (slotId) => !equipment.getItemInSlot(slotId),
            );
            if (emptyRingSlot) {
                return itemScore > 0 ? emptyRingSlot : null;
            }

            let weakestSlot = null;
            let weakestScore = Infinity;
            for (const slotId of RING_SLOT_IDS) {
                const current = equipment.getItemInSlot(slotId);
                const curScore = this.evaluateItemScore(current, slotId);
                if (curScore < weakestScore) {
                    weakestScore = curScore;
                    weakestSlot = slotId;
                }
            }
            return weakestSlot && itemScore > weakestScore ? weakestSlot : null;
        }

        if (item.slotType === "hand") {
            const mainItem = equipment.getItemInSlot("mainHand");
            const offItem = equipment.getItemInSlot("offHand");

            if (item.handCategory === "weapon") {
                if (!mainItem) return "mainHand";
                if (
                    mainItem.handCategory === "weapon" &&
                    this.evaluateItemScore(item, "mainHand") >
                        this.evaluateItemScore(mainItem, "mainHand")
                ) {
                    return "mainHand";
                }
                if (!offItem) return "offHand";
                if (
                    offItem.handCategory === "weapon" &&
                    this.evaluateItemScore(item, "offHand") >
                        this.evaluateItemScore(offItem, "offHand")
                ) {
                    return "offHand";
                }
                return null;
            }

            if (item.handCategory === "shield") {
                if (!offItem) return "offHand";
                if (
                    offItem.handCategory === "shield" &&
                    this.evaluateItemScore(item, "offHand") >
                        this.evaluateItemScore(offItem, "offHand")
                ) {
                    return "offHand";
                }
                if (!mainItem) return "mainHand";
                if (
                    mainItem.handCategory === "shield" &&
                    this.evaluateItemScore(item, "mainHand") >
                        this.evaluateItemScore(mainItem, "mainHand")
                ) {
                    return "mainHand";
                }
                return null;
            }
        }

        const compatible = getCompatibleSlotIds(item.slotType);
        for (const slotId of compatible) {
            const current = equipment.getItemInSlot(slotId);
            if (!current) {
                return slotId;
            }
            if (itemScore > this.evaluateItemScore(current, slotId)) {
                return slotId;
            }
        }

        return null;
    }

    /**
     * Picks up a ground `item` for `actor` (marking `skipDropDestruction = true`
     * so stolen/looted items never suffer the random drop destruction penalty),
     * and equips it if better than existing gear or stores it in inventory.
     */
    acquireGroundItemForActor(actor, item) {
        const inventory = actor.getComponent(InventoryComponent);
        if (!inventory || !item) {
            return { pickedUp: false, equipped: false };
        }

        item.skipDropDestruction = true;
        inventory.addItem(item);

        const upgradeSlot = this.findUpgradeSlotForActor(actor, item);
        if (upgradeSlot) {
            const eq = this.equipmentSystem.equipFromInventory(
                actor,
                item.instanceId,
                upgradeSlot,
            );
            if (eq.success) {
                return {
                    pickedUp: true,
                    equipped: true,
                    slotId: upgradeSlot,
                    item,
                };
            }
        }

        return {
            pickedUp: true,
            equipped: false,
            item,
        };
    }

    /**
     * Rolls each held item independently for survival against destruction on enemy
     * death based on its rank (`tier`), dungeon `depth`, `enemyDifficulty`, and
     * `playerLuck`. Looted/stolen items (`skipDropDestruction === true`) always drop intact.
     */
    rollEnemyDrops(
        heldItems,
        {
            playerLuck = 0,
            depth = 1,
            enemyDifficulty = 1,
            baseSurvivalChance = null,
            random = Math.random,
        } = {},
    ) {
        if (!Array.isArray(heldItems) || heldItems.length === 0) {
            return { dropped: [], destroyedCount: 0 };
        }

        const dropped = [];
        let destroyedCount = 0;

        for (const item of heldItems) {
            if (item.skipDropDestruction) {
                dropped.push(item);
                continue;
            }
            const survivalChance = computeLuckDropSurvivalChance(playerLuck, {
                tier: item.tier ?? "basic",
                depth,
                enemyDifficulty,
                ...(baseSurvivalChance !== null
                    ? { baseChance: baseSurvivalChance }
                    : {}),
            });
            if (random() < survivalChance) {
                dropped.push(item);
            } else {
                destroyedCount += 1;
            }
        }

        return { dropped, destroyedCount };
    }
}
