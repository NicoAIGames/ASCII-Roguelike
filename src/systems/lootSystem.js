import { InventoryComponent } from "../components/inventoryComponent.js";
import { EquipmentComponent } from "../components/equipmentComponent.js";
import { createItemInstance } from "../items/itemDefinitions.js";
import {
    computeLuckDropSurvivalChance,
    computeLuckLootQualityBonus,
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
     * `lootProfile` (`"weak"` or `"basic"`), dungeon `depth`, and `playerLuck`.
     */
    populateHumanoidGear(
        enemy,
        {
            lootProfile = "weak",
            depth = 1,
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

        const luckQuality = computeLuckLootQualityBonus(playerLuck);
        const depthBonus = Math.min(0.25, Math.max(0, (depth - 1) * 0.04));
        const upgradeRoll = random();

        if (lootProfile === "weak") {
            // Weak mobs mostly have 1–2 crude items, occasionally upgrading to basic.
            const weaponId =
                upgradeRoll < 0.15 + luckQuality + depthBonus
                    ? pickOne(BASIC_WEAPONS, random)
                    : pickOne(WEAK_WEAPONS, random);

            const weapon = createItemInstance(weaponId);
            inventory.addItem(weapon);
            this.equipmentSystem.equipFromInventory(enemy, weapon.instanceId);

            if (random() < 0.5 + luckQuality * 0.5) {
                const armorId =
                    random() < 0.12 + luckQuality + depthBonus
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
            random() < 0.18 + luckQuality + depthBonus
                ? QUALITY_WEAPONS
                : BASIC_WEAPONS;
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

        const armorSlotsTarget = random() < 0.65 + luckQuality ? 2 : 1;
        for (let i = 0; i < armorSlotsTarget; i++) {
            const gearPool =
                random() < 0.2 + luckQuality + depthBonus
                    ? QUALITY_GEAR
                    : BASIC_ARMOR;
            const piece = createItemInstance(pickOne(gearPool, random));
            inventory.addItem(piece);
            this.equipmentSystem.equipFromInventory(enemy, piece.instanceId);
        }

        if (random() < 0.45 + luckQuality * 0.5) {
            inventory.addItem(createItemInstance(pickOne(EXTRA_BAG_LOOT, random)));
        }
    }

    /**
     * Rolls each held item for survival against destruction on enemy death,
     * boosted logarithmically by `playerLuck`.
     */
    rollEnemyDrops(
        heldItems,
        { playerLuck = 0, baseSurvivalChance = 0.65, random = Math.random } = {},
    ) {
        if (!Array.isArray(heldItems) || heldItems.length === 0) {
            return { dropped: [], destroyedCount: 0 };
        }

        const survivalChance = computeLuckDropSurvivalChance(
            playerLuck,
            baseSurvivalChance,
        );
        const dropped = [];
        let destroyedCount = 0;

        for (const item of heldItems) {
            if (random() < survivalChance) {
                dropped.push(item);
            } else {
                destroyedCount += 1;
            }
        }

        return { dropped, destroyedCount };
    }
}
