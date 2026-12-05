import { RING_SLOT_IDS } from "../items/equipmentSlots.js";
import { formatItemSummary } from "../items/itemDefinitions.js";

/**
 * Renders the Equipment overlay showing all ADOM/Caves-of-Qud body/weapon/tool
 * slots plus all 10 finger ring slots, letting players unequip or quickly
 * equip compatible items from their backpack into any specific slot.
 */
export class EquipmentPanel {
    constructor({
        panel,
        summaryElement = null,
        bodyListElement,
        ringListElement,
        translator = null,
        onUnequip = null,
        onEquipToSlot = null,
    }) {
        if (!panel || !bodyListElement || !ringListElement) {
            throw new TypeError(
                "EquipmentPanel requires panel, bodyListElement, and ringListElement.",
            );
        }

        this.panel = panel;
        this.summaryElement = summaryElement;
        this.bodyListElement = bodyListElement;
        this.ringListElement = ringListElement;
        this.translator = translator;
        this.onUnequip = onUnequip;
        this.onEquipToSlot = onEquipToSlot;
        this.isOpen = false;
    }

    t(key, fallback, params = {}) {
        return this.translator ? this.translator.t(key, params) : fallback;
    }

    open(snapshot) {
        this.render(snapshot);
        this.panel.hidden = false;
        this.panel.setAttribute("aria-hidden", "false");
        this.isOpen = true;
    }

    close() {
        this.panel.hidden = true;
        this.panel.setAttribute("aria-hidden", "true");
        this.isOpen = false;
    }

    renderSlotRow(slot, inventory, snapshot) {
        const row = document.createElement("div");
        row.className = "equipment-slot-row";

        const info = document.createElement("div");
        info.className = "attribute-info";

        const slotTitle = document.createElement("div");
        slotTitle.className = "equipment-slot-name";
        slotTitle.textContent = slot.label;

        const itemTitle = document.createElement("div");
        itemTitle.className = "attribute-name";

        const itemStats = document.createElement("div");
        itemStats.className = "attribute-desc";

        if (slot.item) {
            let modeNote = "";
            if (slot.item.handCategory === "shield") {
                modeNote =
                    slot.id === "mainHand"
                        ? " [Main-Hand: 2x Shield]"
                        : " [Off-Hand: 1x Shield]";
            } else if (
                slot.item.handCategory === "weapon" &&
                slot.id === "offHand"
            ) {
                modeNote = " [Off-Hand: Extra strike every 2nd turn]";
            }
            itemTitle.textContent = `[${slot.item.glyph}] ${slot.item.name}${modeNote}`;
            itemStats.textContent = formatItemSummary(slot.item);
        } else {
            itemTitle.textContent = this.t("ui.emptySlot", "(Empty)");
            itemTitle.classList.add("is-muted");
        }

        info.append(slotTitle, itemTitle);
        if (slot.item && itemStats.textContent) {
            info.appendChild(itemStats);
        }

        const actions = document.createElement("div");
        actions.className = "inventory-actions";

        if (slot.item) {
            const unequipBtn = document.createElement("button");
            unequipBtn.type = "button";
            unequipBtn.className = "menu-secondary-btn is-compact";
            unequipBtn.textContent = this.t("ui.unequip", "Unequip");
            unequipBtn.addEventListener("click", () => {
                const updated = this.onUnequip?.(slot.id);
                if (updated) this.render(updated);
            });
            actions.appendChild(unequipBtn);
        } else {
            const compatible = inventory.filter(
                (item) => item.slotType === slot.slotType,
            );
            for (const candidate of compatible.slice(0, 2)) {
                const equipBtn = document.createElement("button");
                equipBtn.type = "button";
                equipBtn.className = "menu-secondary-btn is-compact is-equip";
                equipBtn.textContent = `${this.t("ui.equip", "Equip")}: ${candidate.name}`;
                equipBtn.addEventListener("click", () => {
                    const updated = this.onEquipToSlot?.(
                        candidate.instanceId,
                        slot.id,
                    );
                    if (updated) this.render(updated);
                });
                actions.appendChild(equipBtn);
            }
        }

        row.append(info, actions);
        return row;
    }

    render(snapshot) {
        const slots = snapshot?.equipment ?? [];
        const inventory = snapshot?.inventory ?? [];
        const combat = snapshot?.combatStats;

        if (this.summaryElement && combat) {
            const flat = Math.round(combat.flatArmor ?? 0);
            const pct = Math.round(combat.percentArmor ?? 0);
            this.summaryElement.textContent =
                `Hit +${combat.toHit} · Dodge +${combat.evasion} · Armor ${flat} flat / ${pct}% · Wt ${snapshot.carriedWeight ?? 0}/${snapshot.carryCapacity ?? 50}`;
        }

        this.bodyListElement.replaceChildren();
        this.ringListElement.replaceChildren();

        const ringSet = new Set(RING_SLOT_IDS);
        for (const slot of slots) {
            const row = this.renderSlotRow(slot, inventory, snapshot);
            if (ringSet.has(slot.id)) {
                this.ringListElement.appendChild(row);
            } else {
                this.bodyListElement.appendChild(row);
            }
        }
    }
}
