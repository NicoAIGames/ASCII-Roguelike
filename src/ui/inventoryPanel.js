import { EQUIPMENT_SLOT_MAP } from "../items/equipmentSlots.js";
import { formatItemSummary } from "../items/itemDefinitions.js";

/**
 * Renders the Inventory overlay allowing players to inspect items, view
 * bonuses/detriments and weight, equip gear, or drop items to the floor.
 */
export class InventoryPanel {
    constructor({
        panel,
        weightElement = null,
        listElement,
        detailElement = null,
        translator = null,
        onEquip = null,
        onDrop = null,
    }) {
        if (!panel || !listElement) {
            throw new TypeError(
                "InventoryPanel requires panel and listElement.",
            );
        }

        this.panel = panel;
        this.weightElement = weightElement;
        this.listElement = listElement;
        this.detailElement = detailElement;
        this.translator = translator;
        this.onEquip = onEquip;
        this.onDrop = onDrop;

        this.selectedInstanceId = null;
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

    render(snapshot) {
        const items = snapshot?.inventory ?? [];
        const carried = snapshot?.carriedWeight ?? 0;
        const capacity = snapshot?.carryCapacity ?? 50;

        if (this.weightElement) {
            this.weightElement.textContent = this.t(
                "ui.weightLabel",
                `Weight: ${carried} / ${capacity}`,
                { carried, capacity },
            );
        }

        this.listElement.replaceChildren();

        if (items.length === 0) {
            const emptyEl = document.createElement("p");
            emptyEl.className = "menu-placeholder-note";
            emptyEl.textContent = this.t(
                "ui.emptyBag",
                "Your backpack is empty.",
            );
            this.listElement.appendChild(emptyEl);
            this.renderDetail(null);
            return;
        }

        let inspectedItem = null;

        for (const item of items) {
            if (item.instanceId === this.selectedInstanceId) {
                inspectedItem = item;
            }

            const row = document.createElement("div");
            row.className = "inventory-row";

            const info = document.createElement("div");
            info.className = "attribute-info";

            const title = document.createElement("div");
            title.className = "attribute-name";
            const slotLabel =
                item.slotType === "ring"
                    ? "Ring"
                    : item.slotType === "hand"
                      ? "Hand (Main/Off)"
                      : EQUIPMENT_SLOT_MAP[item.slotType]?.label ?? item.slotType;
            title.textContent = `[${item.glyph}] ${item.name} (${slotLabel})`;

            const statsLine = document.createElement("div");
            statsLine.className = "attribute-desc";
            const summary = formatItemSummary(item);
            statsLine.textContent = summary
                ? `${summary} · ${item.weight ?? 0} wt`
                : `${item.weight ?? 0} wt`;

            info.append(title, statsLine);

            const actions = document.createElement("div");
            actions.className = "inventory-actions";

            const inspectBtn = document.createElement("button");
            inspectBtn.type = "button";
            inspectBtn.className = "menu-secondary-btn is-compact";
            inspectBtn.textContent = this.t("ui.inspect", "Inspect");
            inspectBtn.addEventListener("click", () => {
                this.selectedInstanceId =
                    this.selectedInstanceId === item.instanceId
                        ? null
                        : item.instanceId;
                this.render(snapshot);
            });

            const equipBtn = document.createElement("button");
            equipBtn.type = "button";
            equipBtn.className = "menu-secondary-btn is-compact is-equip";
            equipBtn.textContent = this.t("ui.equip", "Equip");
            equipBtn.addEventListener("click", () => {
                const updated = this.onEquip?.(item.instanceId);
                if (updated) this.render(updated);
            });

            const dropBtn = document.createElement("button");
            dropBtn.type = "button";
            dropBtn.className = "menu-secondary-btn is-compact";
            dropBtn.textContent = this.t("ui.drop", "Drop");
            dropBtn.addEventListener("click", () => {
                const updated = this.onDrop?.(item.instanceId);
                if (updated) this.render(updated);
            });

            actions.append(inspectBtn, equipBtn, dropBtn);
            row.append(info, actions);
            this.listElement.appendChild(row);
        }

        this.renderDetail(inspectedItem);
    }

    renderDetail(item) {
        if (!this.detailElement) return;
        this.detailElement.replaceChildren();

        if (!item) {
            this.detailElement.hidden = true;
            return;
        }

        this.detailElement.hidden = false;

        const heading = document.createElement("div");
        heading.className = "attribute-name";
        heading.textContent = `${item.name} (${item.tier})`;

        const desc = document.createElement("div");
        desc.className = "attribute-desc";
        desc.textContent = item.description || "";

        const stats = document.createElement("div");
        stats.className = "attribute-desc";
        stats.textContent =
            formatItemSummary(item) ||
            this.t("ui.itemNoEffects", "No passive stat modifiers.");

        this.detailElement.append(heading, desc, stats);
    }
}
