import { InventoryComponent } from "../components/inventoryComponent.js";
import { EquipmentComponent } from "../components/equipmentComponent.js";
import { StatModifierComponent } from "../components/statModifierComponent.js";
import { CombatStatsComponent } from "../components/combatStatsComponent.js";
import { AttributeComponent } from "../components/attributeComponent.js";
import { HealthComponent } from "../components/healthComponent.js";
import { ResourcePoolComponent } from "../components/resourcePoolComponent.js";
import { EnemyComponent } from "../components/enemyComponent.js";

const EQUIP_MODIFIER_PREFIX = "equip:";

/**
 * Synchronizes an actor's StatModifierComponent and active weapon damage dice
 * from its EquipmentComponent, and handles equip/unequip/carry validations
 * identically for both the player and humanoid enemies.
 */
export class EquipmentSystem {
    constructor(statResolver) {
        this.statResolver = statResolver;
    }

    /** Rebuilds all `equip:` modifiers and active mainHand weapon dice on `entity`. */
    syncEntityStats(entity) {
        const equipment = entity.getComponent(EquipmentComponent);
        const modComp = entity.getComponent(StatModifierComponent);
        const combatStats = entity.getComponent(CombatStatsComponent);

        if (modComp) {
            for (const existing of modComp.getAllModifiers()) {
                if (existing.id.startsWith(EQUIP_MODIFIER_PREFIX)) {
                    modComp.removeModifier(existing.id);
                }
            }

            if (equipment) {
                for (const { slotId, item } of equipment.getEquippedItems()) {
                    // Off-hand weapons strike via their own every-2nd-turn attack rather
                    // than passively boosting Main Hand attacks with their To-Hit.
                    if (
                        slotId === "offHand" &&
                        item.handCategory === "weapon"
                    ) {
                        continue;
                    }

                    // Shields grant double modifiers in Main Hand, 1x in Off Hand.
                    const scale =
                        slotId === "mainHand" && item.handCategory === "shield"
                            ? 2
                            : 1;

                    const mods = item.modifiers ?? [];
                    for (let i = 0; i < mods.length; i++) {
                        const mod = mods[i];
                        modComp.addModifier({
                            id: `${EQUIP_MODIFIER_PREFIX}${slotId}:${i}:${mod.stat}`,
                            stat: mod.stat,
                            mode: mod.mode,
                            value:
                                mod.mode === "add"
                                    ? mod.value * scale
                                    : mod.value,
                        });
                    }
                }
            }
        }

        if (combatStats && equipment) {
            if (!combatStats.naturalDamageDice) {
                combatStats.naturalDamageDice = combatStats.getDamageDice();
            }
            const mainHandItem = equipment.getItemInSlot("mainHand");
            // Only a weapon in Main Hand overrides unarmed dice; shields keep unarmed combat stats.
            if (mainHandItem?.handCategory === "weapon" && mainHandItem.damageDice) {
                combatStats.setDamageDice(mainHandItem.damageDice);
            } else {
                combatStats.setDamageDice(combatStats.naturalDamageDice);
            }
        }

        if (
            entity.getComponent(AttributeComponent) &&
            !entity.hasComponent(EnemyComponent) &&
            this.statResolver
        ) {
            const derived = this.statResolver.getDerivedCombatStats(entity);
            const health = entity.getComponent(HealthComponent);
            if (health) {
                health.maximum = derived.maxHealth;
                health.current = Math.min(health.current, health.maximum);
            }
            const resources = entity.getComponent(ResourcePoolComponent);
            if (resources) {
                resources.syncMaxima(derived.maxStamina, derived.maxMana);
            }
        }
    }

    /** Computes combined weight of equipped gear + backpack items. */
    getTotalCarriedWeight(entity) {
        const inv = entity.getComponent(InventoryComponent);
        const equip = entity.getComponent(EquipmentComponent);
        return (inv?.getTotalWeight() ?? 0) + (equip?.getTotalWeight() ?? 0);
    }

    /** Returns true if adding `extraWeight` fits within `entity`'s Strength carry limit. */
    canCarryAdditionalWeight(entity, extraWeight = 0) {
        const derived = this.statResolver.getDerivedCombatStats(entity);
        return this.getTotalCarriedWeight(entity) + extraWeight <= derived.carryCapacity;
    }

    /**
     * Equips `instanceId` from `entity`'s InventoryComponent into `slotId` (or
     * auto-chosen compatible slot when `slotId` is omitted), checking STR req.
     */
    equipFromInventory(entity, instanceId, slotId = null) {
        const inventory = entity.getComponent(InventoryComponent);
        const equipment = entity.getComponent(EquipmentComponent);
        if (!inventory || !equipment) {
            return { success: false, reason: "missing_components" };
        }

        const item = inventory.getItem(instanceId);
        if (!item) {
            return { success: false, reason: "item_not_found" };
        }

        const effectiveAttrs = this.statResolver.getEffectiveAttributes(entity);
        if ((item.strengthReq ?? 0) > effectiveAttrs.strength) {
            return {
                success: false,
                reason: "strength_too_low",
                requiredStrength: item.strengthReq,
                item,
            };
        }

        const resolvedSlotId = slotId ?? equipment.findTargetSlotForItem(item);
        if (!resolvedSlotId) {
            return { success: false, reason: "no_compatible_slot", item };
        }

        inventory.removeItem(instanceId);
        let displaced = null;
        try {
            displaced = equipment.equip(resolvedSlotId, item);
        } catch (err) {
            inventory.addItem(item);
            return { success: false, reason: "incompatible_slot", error: err };
        }

        if (displaced) {
            inventory.addItem(displaced);
        }

        this.syncEntityStats(entity);
        return {
            success: true,
            slotId: resolvedSlotId,
            item,
            displaced,
        };
    }

    /** Unequips `slotId` back into `entity`'s InventoryComponent. */
    unequipToInventory(entity, slotId) {
        const inventory = entity.getComponent(InventoryComponent);
        const equipment = entity.getComponent(EquipmentComponent);
        if (!inventory || !equipment) {
            return { success: false, reason: "missing_components" };
        }

        const removed = equipment.unequip(slotId);
        if (!removed) {
            return { success: false, reason: "slot_empty" };
        }

        inventory.addItem(removed);
        this.syncEntityStats(entity);
        return {
            success: true,
            slotId,
            item: removed,
        };
    }
}
